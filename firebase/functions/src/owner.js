// The platform owner's tools for people and for speaking to everyone: find any account, see everything about it, and
// act on it. Every call checks the owner's claim on the server and leaves a line in the audit log. Passwords are never
// seen here; accounts live in Firebase Authentication.
const { onCall } = require('firebase-functions/v2/https');
const { db, auth, FieldValue, Timestamp, HttpsError, requireOwner, audit, cleanText } = require('./common');

const uidOf = (v) => {
  const s = String(v || '');
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(s)) throw new HttpsError('invalid-argument', 'Unknown person.');
  return s;
};
const millis = (s) => (s ? Date.parse(s) || null : null);
const row = (u) => ({
  uid: u.uid,
  email: u.email || '',
  name: u.displayName || '',
  verified: Boolean(u.emailVerified),
  suspended: Boolean(u.disabled),
  owner: Boolean(u.customClaims && u.customClaims.owner),
  createdAt: millis(u.metadata.creationTime),
  lastSignIn: millis(u.metadata.lastSignInTime),
});
const found = (promise) => promise.catch((e) => {
  if (e.code === 'auth/user-not-found') return null;
  throw e;
});

/**
 * ownerPeople({ q }) — finds accounts by email, name or id; with no words, the people seen most recently. An exact
 * email or id is looked up directly; anything else reads the account list (at most 10,000 accounts, free of charge).
 */
exports.ownerPeople = onCall({ timeoutSeconds: 120 }, async (request) => {
  requireOwner(request);
  const q = cleanText(request.data && request.data.q, 120, 'search', { required: false }).toLowerCase().normalize('NFKC');
  const exact = q.includes('@') ? await found(auth.getUserByEmail(q)) : /^[a-z0-9_-]{20,128}$/.test(q) ? await found(auth.getUser(String(request.data.q).trim())) : null;
  if (exact) return { people: [row(exact)], scanned: 1, more: false };
  const hits = [];
  let scanned = 0;
  let next;
  do {
    const page = await auth.listUsers(1000, next);
    scanned += page.users.length;
    next = page.pageToken;
    for (const u of page.users) {
      if (!q || String(u.email || '').toLowerCase().includes(q) || String(u.displayName || '').toLowerCase().normalize('NFKC').includes(q)) hits.push(row(u));
    }
  } while (next && scanned < 10_000);
  hits.sort((a, b) => (b.lastSignIn || b.createdAt || 0) - (a.lastSignIn || a.createdAt || 0));
  return { people: hits.slice(0, 50), matches: hits.length, scanned, more: Boolean(next) };
});

/** ownerPerson({ uid }) — one account: its state, churches, what it has written, and its lines in the audit log. */
exports.ownerPerson = onCall(async (request) => {
  requireOwner(request);
  const uid = uidOf(request.data && request.data.uid);
  const user = await found(auth.getUser(uid));
  if (!user) throw new HttpsError('not-found', 'This account no longer exists.');
  const count = async (q) => (await q.count().get()).data().count;
  const lines = (snap) => snap.docs.map((d) => ({ id: d.id, event: d.get('event'), by: d.get('by'), uid: d.get('uid') || null, churchId: d.get('churchId') || null, reason: d.get('reason') || null, at: d.get('at') ? d.get('at').toMillis() : null }));
  const [memberships, posts, comments, filed, did, about, suspended] = await Promise.all([
    db.collection('memberships').where('uid', '==', uid).get(),
    count(db.collection('posts').where('authorId', '==', uid)),
    count(db.collectionGroup('comments').where('authorId', '==', uid)),
    count(db.collection('reports').where('reporterId', '==', uid)),
    db.collection('auditEvents').where('by', '==', uid).orderBy('at', 'desc').limit(15).get(),
    db.collection('auditEvents').where('uid', '==', uid).orderBy('at', 'desc').limit(15).get(),
    db.doc(`suspended/${uid}`).get(),
  ]);
  const refs = memberships.docs.map((m) => db.doc(`churches/${m.get('churchId')}`));
  const churches = refs.length ? await db.getAll(...refs) : [];
  const nameOf = Object.fromEntries(churches.map((c) => [c.id, c.exists ? c.get('name') : '']));
  const activity = [...lines(did), ...lines(about)].filter((l, i, all) => all.findIndex((x) => x.id === l.id) === i).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 20);
  return {
    ...row(user),
    suspendedReason: suspended.exists ? suspended.get('reason') || '' : '',
    churches: memberships.docs.map((m) => ({ churchId: m.get('churchId'), name: nameOf[m.get('churchId')] || '', role: m.get('role'), status: m.get('status') })),
    posts, comments, reportsFiled: filed, activity,
  };
});

/** Hides everything an account has written, or brings back what was hidden this way. Removed items stay removed. */
async function setContent(uid, hide, c) {
  const from = hide ? 'visible' : 'hidden';
  const [posts, comments] = await Promise.all([
    db.collection('posts').where('authorId', '==', uid).where('status', '==', from).get(),
    db.collectionGroup('comments').where('authorId', '==', uid).get(),
  ]);
  const items = [...posts.docs, ...comments.docs.filter((d) => d.get('status') === from)].filter((d) => hide || d.get('hiddenWithAccount') === true);
  const patch = hide
    ? { status: 'hidden', hiddenWithAccount: true, moderatedBy: c.uid, moderatedAt: FieldValue.serverTimestamp() }
    : { status: 'visible', hiddenWithAccount: FieldValue.delete(), moderatedBy: c.uid, moderatedAt: FieldValue.serverTimestamp() };
  for (let i = 0; i < items.length; i += 400) {
    const batch = db.batch();
    items.slice(i, i + 400).forEach((d) => batch.update(d.ref, patch));
    await batch.commit();
  }
  return items.length;
}

/**
 * ownerAccount({ uid, action, reason?, confirm? }) — the owner acts on one account:
 *   suspend | restore: no sign-in and nothing new on the network, at once; restore undoes it. Nothing is erased.
 *   signOut: every device has to sign in again.
 *   confirmEmail: marks the address confirmed (for someone who cannot receive the message, or a reviewer's demo account).
 *   hideContent | showContent: everything they wrote goes out of sight, or comes back.
 *   removeOwner: takes owner access away (and keeps it away while the address is still in OWNER_EMAILS).
 *   delete: erases the account for good (onAccountDeleted erases its data); `confirm` must repeat the email address.
 * Nobody can do these to their own account, and another owner has to lose owner access before being suspended or deleted.
 */
exports.ownerAccount = onCall({ timeoutSeconds: 300 }, async (request) => {
  const c = requireOwner(request);
  const d = request.data || {};
  const uid = uidOf(d.uid);
  const action = d.action;
  if (!['suspend', 'restore', 'signOut', 'confirmEmail', 'hideContent', 'showContent', 'removeOwner', 'delete'].includes(action)) throw new HttpsError('invalid-argument', 'Unknown action.');
  if (uid === c.uid) throw new HttpsError('invalid-argument', 'You cannot do this to your own account.');
  const reason = cleanText(d.reason, 500, 'reason', { required: action === 'suspend' });
  const user = await found(auth.getUser(uid));
  if (!user) throw new HttpsError('not-found', 'This account no longer exists.');
  const isOwner = Boolean(user.customClaims && user.customClaims.owner);
  if (isOwner && (action === 'suspend' || action === 'delete' || action === 'hideContent')) throw new HttpsError('failed-precondition', 'Remove this person\'s owner access first.');
  const email = String(user.email || '').toLowerCase();
  const out = { ok: true };

  if (action === 'suspend') {
    await auth.updateUser(uid, { disabled: true });
    await auth.revokeRefreshTokens(uid);
    // The sign-in they already hold works for up to an hour; this document closes writing to them at once.
    await db.doc(`suspended/${uid}`).set({ by: c.uid, reason, at: FieldValue.serverTimestamp() });
  } else if (action === 'restore') {
    await auth.updateUser(uid, { disabled: false });
    await db.doc(`suspended/${uid}`).delete();
  } else if (action === 'signOut') {
    await auth.revokeRefreshTokens(uid);
  } else if (action === 'confirmEmail') {
    if (!email) throw new HttpsError('failed-precondition', 'This account has no email address.');
    await auth.updateUser(uid, { emailVerified: true });
  } else if (action === 'hideContent') {
    out.count = await setContent(uid, true, c);
  } else if (action === 'showContent') {
    out.count = await setContent(uid, false, c);
  } else if (action === 'removeOwner') {
    if (!isOwner) throw new HttpsError('failed-precondition', 'This person is not an owner.');
    const claims = { ...(user.customClaims || {}) };
    delete claims.owner;
    await auth.setCustomUserClaims(uid, claims);
    await auth.revokeRefreshTokens(uid);
    await db.doc('config/owners').set({ uids: FieldValue.arrayRemove(uid), ...(email ? { removed: FieldValue.arrayUnion(email) } : {}) }, { merge: true });
  } else if (action === 'delete') {
    const words = String(d.confirm || '').trim().toLowerCase();
    if (words !== (email || uid.toLowerCase())) throw new HttpsError('failed-precondition', 'Type the person\'s email address exactly to delete the account.');
    await auth.deleteUser(uid);
  }
  await audit(`account.${action}`, c, { uid, ...(reason ? { reason } : {}), ...(out.count != null ? { count: out.count } : {}) });
  return out;
});

/**
 * ownerRecount() — counts every church's active members and teachers again and corrects the totals shown. They are
 * kept by a trigger, so this is only for repair (about one read per 1,000 members, plus one per church).
 */
exports.ownerRecount = onCall({ timeoutSeconds: 300 }, async (request) => {
  const c = requireOwner(request);
  const count = async (q) => (await q.count().get()).data().count;
  const churches = await db.collection('churches').get();
  let fixed = 0;
  for (const ch of churches.docs) {
    const active = db.collection('memberships').where('churchId', '==', ch.id).where('status', '==', 'active');
    const [memberCount, teacherCount] = await Promise.all([count(active), count(active.where('role', '==', 'teacher'))]);
    if (ch.get('memberCount') !== memberCount || ch.get('teacherCount') !== teacherCount) {
      await ch.ref.update({ memberCount, teacherCount });
      fixed += 1;
    }
  }
  await audit('churches.recounted', c, { churches: churches.size, fixed });
  return { churches: churches.size, fixed };
});

/**
 * setAnnouncement({ en?, ar?, days? }) or setAnnouncement({ clear: true }) — one message for everyone, on the app's
 * Today page, for 1 to 30 days. A reader who closes it does not see it again; a new one shows again.
 */
exports.setAnnouncement = onCall(async (request) => {
  const c = requireOwner(request);
  const d = request.data || {};
  const ref = db.doc('config/announcement');
  if (d.clear === true) {
    await ref.delete();
    await audit('announcement.cleared', c);
    return { ok: true };
  }
  const en = cleanText(d.en, 400, 'English text', { required: false });
  const ar = cleanText(d.ar, 400, 'Arabic text', { required: false });
  if (!en && !ar) throw new HttpsError('invalid-argument', 'Write the message first.');
  const days = d.days == null ? 7 : d.days;
  if (!Number.isInteger(days) || days < 1 || days > 30) throw new HttpsError('invalid-argument', 'An announcement stays for 1 to 30 days.');
  await ref.set({ en, ar, by: c.uid, at: FieldValue.serverTimestamp(), until: Timestamp.fromMillis(Date.now() + days * 86_400_000) });
  await audit('announcement.set', c, { days });
  return { ok: true };
});
