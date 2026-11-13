// Church and platform administration (Task1 §9, §11, §30): the owner approves, suspends and restores churches,
// hands a church to a new pastor and approves its YouTube channel; a pastor manages only their own members and
// teachers. Every action is checked against the caller's real role and written to the audit log.
const { onCall } = require('firebase-functions/v2/https');
const {
  db, auth, FieldValue, Timestamp, HttpsError, DEFAULTS, LIMITS, config, forgetConfig, caller, requireOwner, membershipId,
  requireChurchRole, audit, notify, cleanText,
} = require('./common');

const OWNER_EMAILS = () => String(process.env.OWNER_EMAILS || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
const id64 = (v, what = 'church') => {
  const s = String(v || '');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(s)) throw new HttpsError('invalid-argument', `Unknown ${what}.`);
  return s;
};

/**
 * claimOwner() — gives the platform-owner role to an account whose confirmed email is listed in OWNER_EMAILS
 * (functions/.env.<project>). The app then refreshes its sign-in to receive the role.
 */
exports.claimOwner = onCall(async (request) => {
  const c = caller(request, { verified: true });
  if (!OWNER_EMAILS().includes(c.email)) throw new HttpsError('permission-denied', 'This account is not a platform owner.');
  // An owner removed from the console stays out, even while their address is still in the list.
  const removed = (await db.doc('config/owners').get()).get('removed') || [];
  if (removed.includes(c.email)) throw new HttpsError('permission-denied', 'Owner access was removed from this account.');
  const user = await auth.getUser(c.uid);
  await auth.setCustomUserClaims(c.uid, { ...(user.customClaims || {}), owner: true });
  await db.doc('config/owners').set({ uids: FieldValue.arrayUnion(c.uid) }, { merge: true });
  await audit('owner.claimed', c);
  return { owner: true };
});

/** setChurchStatus({ churchId, status: 'active' | 'suspended', reason }) — the owner approves, suspends or restores. */
exports.setChurchStatus = onCall(async (request) => {
  const c = requireOwner(request);
  const churchId = id64(request.data && request.data.churchId);
  const status = request.data && request.data.status;
  if (!['active', 'suspended'].includes(status)) throw new HttpsError('invalid-argument', 'Choose active or suspended.');
  const reason = cleanText(request.data && request.data.reason, 500, 'reason', { required: status === 'suspended' });
  const ref = db.doc(`churches/${churchId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Unknown church.');
  const patch = { status, statusReason: reason, statusAt: FieldValue.serverTimestamp() };
  if (status === 'active') patch.verifiedUntil = Timestamp.fromMillis(Date.now() + 365 * 86_400_000);
  await ref.update(patch);
  await audit(`church.${status}`, c, { churchId, reason });
  await notify(snap.get('pastorUid'), status === 'active' ? 'churchApproved' : 'churchSuspended', { churchId, churchName: snap.get('name'), note: reason });
  return { ok: true };
});

/**
 * updateChurchAdmin({ churchId, name?, youtubeChannelId?, about?, city?, country?, language?, website?, contact?, joinPolicy? })
 * — the name and the approved channel are the owner's alone; the rest is what a pastor can also change.
 */
exports.updateChurchAdmin = onCall(async (request) => {
  const c = requireOwner(request);
  const d = request.data || {};
  const churchId = id64(d.churchId);
  const patch = {};
  if (d.name != null) patch.name = cleanText(d.name, 120, 'church name');
  if (d.youtubeChannelId !== undefined) {
    if (d.youtubeChannelId !== null && !/^UC[A-Za-z0-9_-]{22}$/.test(String(d.youtubeChannelId))) throw new HttpsError('invalid-argument', 'A YouTube channel id starts with UC and has 24 characters.');
    patch.youtubeChannelId = d.youtubeChannelId;
    patch.youtubeRequest = FieldValue.delete();
    if (d.youtubeChannelId === null) Object.assign(patch, { isLive: false, live: null, upcoming: null });
  }
  const texts = { about: 2000, city: 80, country: 80, language: 8, website: 300, contact: 200 };
  for (const [k, max] of Object.entries(texts)) if (d[k] != null) patch[k] = cleanText(d[k], max, k, { required: false });
  if (d.joinPolicy != null) {
    if (!['open', 'approval'].includes(d.joinPolicy)) throw new HttpsError('invalid-argument', 'Choose open or approval.');
    patch.joinPolicy = d.joinPolicy;
  }
  if (!Object.keys(patch).length) throw new HttpsError('invalid-argument', 'Nothing to change.');
  await db.doc(`churches/${churchId}`).update(patch);
  await audit('church.adminUpdate', c, { churchId, fields: Object.keys(patch) });
  return { ok: true };
});

/** Finds a channel id in what a pastor pastes: the id itself or a youtube.com/channel/UC… address. */
function channelIdFrom(input) {
  const m = String(input || '').match(/(?:^|\/channel\/)(UC[A-Za-z0-9_-]{22})(?:$|[/?#])/);
  return m ? m[1] : null;
}

/**
 * proposeChannel({ churchId, channel }) — the pastor submits the church's official YouTube channel; it is used only
 * after the owner approves it (D3, D6), so nobody can attach someone else's channel to a church.
 */
exports.proposeChannel = onCall(async (request) => {
  const c = caller(request, { verified: true });
  const churchId = id64(request.data && request.data.churchId);
  await requireChurchRole({ ...c, owner: false }, churchId, ['pastor']);
  const channelId = channelIdFrom(request.data && request.data.channel);
  if (!channelId) throw new HttpsError('invalid-argument', 'Paste the channel address that contains /channel/UC… (YouTube → your channel → Share → Copy channel ID).');
  await db.doc(`churches/${churchId}`).update({ youtubeRequest: { channelId, by: c.uid, at: Timestamp.now() } });
  await audit('church.channelProposed', c, { churchId, channelId });
  const owners = (await db.doc('config/owners').get()).get('uids') || [];
  await Promise.all(owners.map((uid) => notify(uid, 'channelRequest', { churchId })));
  return { channelId };
});

/** transferPastor({ churchId, toUid }) — the owner hands a church to another of its members (D13). */
exports.transferPastor = onCall(async (request) => {
  const c = requireOwner(request);
  const churchId = id64(request.data && request.data.churchId);
  const toUid = id64(request.data && request.data.toUid, 'person');
  await db.runTransaction(async (tx) => {
    const ref = db.doc(`churches/${churchId}`);
    const ch = await tx.get(ref);
    if (!ch.exists) throw new HttpsError('not-found', 'Unknown church.');
    const toRef = db.doc(`memberships/${membershipId(churchId, toUid)}`);
    const to = await tx.get(toRef);
    if (!to.exists || to.get('status') !== 'active') throw new HttpsError('failed-precondition', 'The new pastor must be an active member of this church.');
    const other = await tx.get(db.collection('memberships').where('uid', '==', toUid).where('role', '==', 'pastor').where('status', '==', 'active').limit(1));
    if (!other.empty && other.docs[0].get('churchId') !== churchId) throw new HttpsError('failed-precondition', 'This person already leads another church.');
    const oldUid = ch.get('pastorUid');
    if (oldUid && oldUid !== toUid) {
      const oldRef = db.doc(`memberships/${membershipId(churchId, oldUid)}`);
      const old = await tx.get(oldRef);
      if (old.exists) tx.update(oldRef, { role: 'member', updatedAt: FieldValue.serverTimestamp() });
    }
    tx.update(toRef, { role: 'pastor', updatedAt: FieldValue.serverTimestamp() });
    tx.update(ref, { pastorUid: toUid, pastorName: to.get('displayName') || '', needsPastor: FieldValue.delete() });
    audit('church.pastorTransferred', c, { churchId, from: oldUid || null, to: toUid }, tx);
  });
  await notify(toUid, 'roleChanged', { churchId, role: 'pastor' });
  return { ok: true };
});

/**
 * setMember({ churchId, uid, action }) — a pastor (or the owner) manages one person in their own church.
 * Teachers may only ban or unban regular members. Nobody acts on themselves. Another pastor of the church (a church
 * may have several) can be removed or made a member only by the lead pastor (church.pastorUid) or the owner; the lead
 * pastor changes only through the owner (transferPastor).
 */
exports.setMember = onCall(async (request) => {
  const c = caller(request);
  const d = request.data || {};
  const churchId = id64(d.churchId);
  const uid = id64(d.uid, 'person');
  const action = d.action;
  if (!['approve', 'ban', 'unban', 'remove', 'makeTeacher', 'makeMember'].includes(action)) throw new HttpsError('invalid-argument', 'Unknown action.');
  if (uid === c.uid) throw new HttpsError('invalid-argument', 'You cannot change your own role.');
  const outcome = await db.runTransaction(async (tx) => {
    const { church, membership } = await requireChurchRole(c, churchId, ['pastor', 'teacher'], tx);
    const isTeacher = membership && membership.role === 'teacher';
    if (isTeacher && !['ban', 'unban'].includes(action)) throw new HttpsError('permission-denied', 'Teachers may only block or unblock church members.');
    const ref = db.doc(`memberships/${membershipId(churchId, uid)}`);
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'This person is not in your church.');
    const m = snap.data();
    if (isTeacher && m.role !== 'member') throw new HttpsError('permission-denied', 'Teachers may only block or unblock regular members.');
    if (isTeacher && action === 'ban' && m.status !== 'active') throw new HttpsError('failed-precondition', 'Only an active member can be blocked.');
    if (m.role === 'pastor') {
      if (uid === church.pastorUid) throw new HttpsError('permission-denied', 'The lead pastor changes only through the platform owner.');
      if (!(c.owner || c.uid === church.pastorUid) || !['remove', 'makeMember'].includes(action)) {
        throw new HttpsError('permission-denied', 'Only the lead pastor or the platform owner can change another pastor\'s role.');
      }
    }
    const now = FieldValue.serverTimestamp();
    if (action === 'approve') {
      if (m.status !== 'pending') throw new HttpsError('failed-precondition', 'This person is not waiting for approval.');
      tx.update(ref, { status: 'active', updatedAt: now });
    } else if (action === 'ban') {
      if (m.status === 'banned') throw new HttpsError('failed-precondition', 'This person is already blocked.');
      tx.update(ref, { status: 'banned', updatedAt: now });
    } else if (action === 'unban') {
      if (m.status !== 'banned') throw new HttpsError('failed-precondition', 'This person is not banned.');
      tx.update(ref, { status: 'active', updatedAt: now });
    } else if (action === 'remove') {
      tx.delete(ref);
    } else if (action === 'makeTeacher') {
      if (m.status !== 'active') throw new HttpsError('failed-precondition', 'Approve this person as a member first.');
      tx.update(ref, { role: 'teacher', updatedAt: now });
    } else if (action === 'makeMember') {
      if (m.role !== 'teacher' && m.role !== 'pastor') throw new HttpsError('failed-precondition', 'This person is not a teacher.');
      tx.update(ref, { role: 'member', updatedAt: now });
    }
    audit(`member.${action}`, c, { churchId, uid }, tx);
    return action;
  });
  const kinds = { approve: 'membershipApproved', makeTeacher: 'roleChanged', makeMember: 'roleChanged' };
  if (kinds[outcome]) await notify(uid, kinds[outcome], { churchId, role: outcome === 'makeTeacher' ? 'teacher' : 'member' });
  return { ok: true };
});

/** setPlatformConfig({ ...settings }) — the owner changes limits and switches (config/platform). */
exports.setPlatformConfig = onCall(async (request) => {
  const c = requireOwner(request);
  const d = request.data || {};
  const patch = {};
  for (const [k, def] of Object.entries(DEFAULTS)) {
    if (!(k in d)) continue;
    const v = d[k];
    if (typeof def === 'boolean') {
      if (typeof v !== 'boolean') throw new HttpsError('invalid-argument', `${k} must be true or false.`);
    } else if (!Number.isInteger(v) || v < 0 || v > 10_000) {
      throw new HttpsError('invalid-argument', `${k} must be a whole number.`);
    }
    const range = LIMITS[k];
    if (range && (v < range[0] || v > range[1])) throw new HttpsError('invalid-argument', `${k} must be between ${range[0]} and ${range[1]}.`);
    patch[k] = v;
  }
  if (!Object.keys(patch).length) throw new HttpsError('invalid-argument', 'Nothing to change.');
  const ref = db.doc('config/platform');
  await ref.set({ ...patch, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  // The budget guard's warning goes once every paid feature is back on (it comes back if the cost is still over budget).
  const now = (await ref.get()).data();
  if (now.killSwitchAt && now.uploadsEnabled !== false && now.aiEnabled !== false && now.youtubeSyncEnabled !== false) await ref.update({ killSwitchAt: FieldValue.delete() });
  // The rules can only ask whether a document exists without failing on a missing one, so the freeze is a document too.
  if (patch.networkFrozen === true) await db.doc('config/frozen').set({ by: c.uid, at: FieldValue.serverTimestamp() });
  if (patch.networkFrozen === false) await db.doc('config/frozen').delete();
  forgetConfig();
  await audit('config.changed', c, { fields: Object.keys(patch) });
  return { ok: true };
});

/** ownerOverview() — real counts for the owner's dashboard (aggregation queries: about one read per 1,000 items). */
exports.ownerOverview = onCall(async (request) => {
  requireOwner(request);
  const count = async (q) => (await q.count().get()).data().count;
  const week = Timestamp.fromMillis(Date.now() - 7 * 86_400_000);
  const churches = db.collection('churches');
  const [active, pending, suspended, users, pastors, teachers, requests, reports, invites, posts, cfg, yt, billing, ownersDoc, announcement, accountsSuspended] = await Promise.all([
    count(churches.where('status', '==', 'active')),
    count(churches.where('status', '==', 'pending')),
    count(churches.where('status', '==', 'suspended')),
    count(db.collection('users')),
    count(db.collection('memberships').where('role', '==', 'pastor').where('status', '==', 'active')),
    count(db.collection('memberships').where('role', '==', 'teacher').where('status', '==', 'active')),
    count(db.collection('churchRequests').where('status', '==', 'pending')),
    count(db.collection('reports').where('status', '==', 'open')),
    count(db.collection('invitations').where('createdAt', '>=', week)),
    count(db.collection('posts').where('createdAt', '>=', week)),
    config(),
    db.doc('config/youtube').get(),
    db.doc('config/billing').get(),
    db.doc('config/owners').get(),
    db.doc('config/announcement').get(),
    count(db.collection('suspended')),
  ]);
  const ytKey = await require('./service-keys')._internal.serviceKey('youtube');
  const uids = ownersDoc.get('uids') || [];
  const owners = uids.length ? (await auth.getUsers(uids.map((uid) => ({ uid })))).users.map((u) => ({ uid: u.uid, email: u.email || '', name: u.displayName || '' })) : [];
  return {
    churches: { active, pending, suspended }, users, pastors, teachers, pendingRequests: requests, openReports: reports,
    invitationsThisWeek: invites, postsThisWeek: posts, config: cfg, owners, accountsSuspended,
    billing: billing.exists ? { cost: billing.get('cost') || 0, budget: billing.get('budget') || 0, currency: billing.get('currency') || '', at: billing.get('at') ? billing.get('at').toMillis() : null } : null,
    announcement: announcement.exists ? { en: announcement.get('en') || '', ar: announcement.get('ar') || '', until: announcement.get('until') ? announcement.get('until').toMillis() : null } : null,
    youtube: yt.exists ? { unitsToday: yt.get('units') || 0, day: yt.get('day') || null, quotaExceededAt: yt.get('quotaExceededAt') || null, apiKey: Boolean(ytKey) } : { unitsToday: 0, apiKey: Boolean(ytKey) },
  };
});

exports._test = { channelIdFrom };
