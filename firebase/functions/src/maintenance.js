// Background upkeep: expiring stories, leftover uploads, account creation and deletion, and the spending guard.
const functionsV1 = require('firebase-functions/v1');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onMessagePublished } = require('firebase-functions/v2/pubsub');
const { getStorage } = require('firebase-admin/storage');
const { db, FieldValue, Timestamp, forgetConfig, audit, notify } = require('./common');

/** Every hour: stories past their time are deleted (their photos, comments and reactions go with them, onPostDeleted). */
exports.expireStories = onSchedule({ schedule: 'every 60 minutes', timeoutSeconds: 300 }, async () => {
  const old = await db.collection('posts').where('kind', '==', 'story').where('expiresAt', '<=', Timestamp.now()).limit(400).get();
  const batch = db.batch();
  old.docs.forEach((d) => batch.delete(d.ref));
  if (old.size) await batch.commit();
  // Originals the backend never processed (an upload for a post that was never created) are removed after a day.
  const [files] = await getStorage().bucket().getFiles({ prefix: 'uploads/', maxResults: 500 });
  const dayAgo = Date.now() - 86_400_000;
  await Promise.all(files.filter((f) => Date.parse(f.metadata.timeCreated) < dayAgo).map((f) => f.delete().catch(() => undefined)));
});

// Account lifecycle. Gen-1 auth triggers (gen 2 has no plain "user created/deleted" event); same limits as the rest.
const v1 = functionsV1.runWith({ maxInstances: 2, minInstances: 0, memory: '256MB', timeoutSeconds: 120 });

/** A new account: a profile row (counted on the owner's dashboard) with no role of any kind. */
exports.onAccountCreated = v1.auth.user().onCreate(async (user) => {
  await db.doc(`users/${user.uid}`).set({ createdAt: FieldValue.serverTimestamp() }, { merge: true });
});

/**
 * A deleted account (Task1 §22, store rules): its profile, synced data, saved posts, notifications, rate limits and
 * memberships are erased; its comments stay in their threads under "Former member". A church whose pastor left is
 * flagged for the owner, who assigns a new pastor.
 */
exports.onAccountDeleted = v1.auth.user().onDelete(async (user) => {
  const uid = user.uid;
  await db.recursiveDelete(db.doc(`users/${uid}`));
  await Promise.all([db.doc(`userData/${uid}`).delete(), db.doc(`rate/${uid}`).delete(), db.doc(`suspended/${uid}`).delete()]);
  const memberships = await db.collection('memberships').where('uid', '==', uid).get();
  for (const m of memberships.docs) {
    const churchId = m.get('churchId');
    const church = m.get('role') === 'pastor' ? await db.doc(`churches/${churchId}`).get() : null;
    // Only the lead pastor's leaving matters to the church: another of its pastors (a church may have several) takes
    // over; with none, the church is flagged for the owner.
    if (church && church.exists && church.get('pastorUid') === uid) {
      const pastors = await db.collection('memberships').where('churchId', '==', churchId).where('role', '==', 'pastor').where('status', '==', 'active').get();
      const next = pastors.docs.find((d) => d.get('uid') !== uid);
      if (next) {
        await church.ref.update({ pastorUid: next.get('uid'), pastorName: next.get('displayName') || '' }).catch(() => undefined);
        await audit('church.leadPastorReplaced', null, { churchId, to: next.get('uid') });
      } else {
        await church.ref.update({ pastorUid: null, pastorName: '', needsPastor: true }).catch(() => undefined);
        await audit('church.pastorAccountDeleted', null, { churchId });
      }
    }
    await m.ref.delete();
  }
  const comments = await db.collectionGroup('comments').where('authorId', '==', uid).get();
  for (let i = 0; i < comments.size; i += 400) {
    const batch = db.batch();
    comments.docs.slice(i, i + 400).forEach((d) => batch.update(d.ref, { authorName: 'Former member', authorId: 'deleted' }));
    await batch.commit();
  }
});

/**
 * The spending guard (D5). A Cloud Billing budget publishes to the Pub/Sub topic "budget-alerts" (docs/COSTS.md
 * tells how to connect it). When the month's cost reaches the budget, the paid features switch off at once — photo
 * uploads, AI answers and the YouTube sync — and the owner is told. Reading the Bible, churches and posts keeps
 * working. The owner switches them back on in the owner console.
 */
exports.budgetGuard = onMessagePublished('budget-alerts', async (event) => {
  const msg = event.data.message.json || {};
  const cost = Number(msg.costAmount || 0);
  const budget = Number(msg.budgetAmount || 0);
  await db.doc('config/billing').set({ cost, budget, at: FieldValue.serverTimestamp(), currency: msg.currencyCode || '' }, { merge: true });
  if (!budget || cost < budget) return;
  const cfg = await db.doc('config/platform').get();
  if (cfg.exists && cfg.get('killSwitchAt') && cfg.get('uploadsEnabled') === false) return;
  await db.doc('config/platform').set({ uploadsEnabled: false, aiEnabled: false, youtubeSyncEnabled: false, killSwitchAt: FieldValue.serverTimestamp() }, { merge: true });
  forgetConfig();
  await audit('billing.killSwitch', null, { cost, budget });
  const owners = (await db.doc('config/owners').get()).get('uids') || [];
  await Promise.all(owners.map((uid) => notify(uid, 'budget', { cost, budget })));
});
