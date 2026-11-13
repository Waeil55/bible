// Invitation-only church registration (Task1 §10). An invitation is a random 256-bit token shown once to the inviter;
// only its SHA-256 hash is stored. It is bound to one email address, lives 24 hours (config), and is consumed inside
// a transaction, so two people redeeming it at the same moment cannot both succeed (D7).
const crypto = require('crypto');
const { onCall } = require('firebase-functions/v2/https');
const {
  db, auth, FieldValue, Timestamp, HttpsError, config, caller, membershipId, requireChurchRole, audit, rateLimit, notify,
  cleanText, searchTokens, requireOpen,
} = require('./common');

const SITE = process.env.SITE_URL || 'https://askholybible.com';
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const hash = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
const sameHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const maskEmail = (e) => e.replace(/^(.)([^@]*)(@.*)$/, (_, a, b, d) => a + '*'.repeat(Math.min(b.length, 6)) + d);

/** The active church a pastor leads (one per pastor), or null. */
async function pastorChurch(uid, tx) {
  const q = db.collection('memberships').where('uid', '==', uid).where('role', '==', 'pastor').where('status', '==', 'active').limit(1);
  const snap = tx ? await tx.get(q) : await q.get();
  return snap.empty ? null : snap.docs[0].data().churchId;
}

/**
 * createInvitation({ kind: 'pastor' | 'teacher', email, churchId? }) → { id, link, expiresAt }
 * Pastor invitations without a church: to found a new church; the owner, or the pastor of an active church (limited
 * per day and in total).
 * Pastor invitations with a church: to serve as another pastor of that church (a church may have several); one of its
 * pastors or the owner. Teacher invitations: a pastor of that church (or the owner), for that church only.
 */
exports.createInvitation = onCall(async (request) => {
  const c = caller(request, { verified: true });
  await requireOpen(c);
  const cfg = await config();
  const kind = request.data && request.data.kind;
  const email = String((request.data && request.data.email) || '').trim().toLowerCase();
  if (!['pastor', 'teacher'].includes(kind)) throw new HttpsError('invalid-argument', 'Choose a pastor or teacher invitation.');
  if (!EMAIL.test(email)) throw new HttpsError('invalid-argument', 'Write the email address of the person you are inviting.');
  if (email === c.email) throw new HttpsError('invalid-argument', 'You cannot invite yourself.');

  let churchId = null;
  let churchName = null;
  if (kind === 'teacher' || (request.data && request.data.churchId)) {
    churchId = String((request.data && request.data.churchId) || '');
    const { church } = await requireChurchRole(c, churchId, ['pastor']);
    churchName = church.name;
    if (kind === 'teacher') await rateLimit(c.uid, 'invTeacher', cfg.teacherInvitesPerDay, 86_400_000, 'You have sent the most teacher invitations allowed today.');
    else await rateLimit(c.uid, 'invCoPastor', cfg.pastorInvitesPerDay, 86_400_000, 'You have sent the most pastor invitations allowed today.');
  } else if (!c.owner) {
    const own = await pastorChurch(c.uid);
    if (!own) throw new HttpsError('permission-denied', 'Only pastors of an approved church can invite other pastors.');
    const ch = await db.doc(`churches/${own}`).get();
    if (!ch.exists || ch.get('status') !== 'active') throw new HttpsError('failed-precondition', 'Your church must be approved before you can invite pastors.');
    churchName = ch.get('name');
    // (only invitations to found a new church count here: pastors invited into one's own church do not)
    const total = await db.collection('invitations').where('invitedBy', '==', c.uid).where('kind', '==', 'pastor').where('churchId', '==', null).count().get();
    if (total.data().count >= cfg.pastorInvitesTotal) throw new HttpsError('resource-exhausted', 'You have used all your pastor invitations. Ask the platform owner for more.');
    await rateLimit(c.uid, 'invPastor', cfg.pastorInvitesPerDay, 86_400_000, 'You have sent the most pastor invitations allowed today.');
  }

  const token = crypto.randomBytes(32).toString('base64url');
  const ref = db.collection('invitations').doc();
  const expiresAt = Timestamp.fromMillis(Date.now() + cfg.inviteTtlHours * 3_600_000);
  await ref.set({
    kind, email, churchId, churchName, invitedBy: c.uid, inviterName: c.name, inviterIsOwner: c.owner,
    tokenHash: hash(token), status: 'pending', createdAt: FieldValue.serverTimestamp(), expiresAt,
  });
  await audit('invitation.created', c, { invitationId: ref.id, kind, churchId });

  // Tell the recipient in the app if they already have an account (never the link itself: it comes from the inviter).
  try {
    const u = await auth.getUserByEmail(email);
    await notify(u.uid, 'invitation', { role: kind, inviterName: c.name, churchName });
  } catch {
    /* no account yet: they will sign up from the link */
  }
  // The token travels after "#", which browsers never send to a server, so it stays out of every access log.
  return { id: ref.id, link: `${SITE}/invite.html#i=${ref.id}&t=${token}`, expiresAt: expiresAt.toMillis() };
});

/** Reads an invitation for the person holding its link, without revealing its email (only a masked hint). */
async function load(data, tx) {
  const id = String((data && data.id) || '');
  const token = String((data && data.token) || '');
  if (!/^[A-Za-z0-9]{10,40}$/.test(id) || token.length < 20 || token.length > 100) throw new HttpsError('not-found', 'This invitation link is not valid.');
  const ref = db.doc(`invitations/${id}`);
  const snap = tx ? await tx.get(ref) : await ref.get();
  if (!snap.exists || !sameHash(snap.get('tokenHash'), hash(token))) throw new HttpsError('not-found', 'This invitation link is not valid.');
  return { ref, inv: snap.data() };
}

function state(inv) {
  if (inv.status === 'used') return 'used';
  if (inv.status === 'revoked') return 'revoked';
  if (inv.expiresAt.toMillis() <= Date.now()) return 'expired';
  return 'valid';
}

/** previewInvitation({ id, token }) → what the invitation is for, whether it is still valid, and for whom (masked). */
exports.previewInvitation = onCall(async (request) => {
  const c = caller(request);
  const { inv } = await load(request.data);
  return {
    kind: inv.kind, inviterName: inv.inviterName, churchName: inv.churchName || null, state: state(inv),
    emailHint: maskEmail(inv.email), forYou: c.email === inv.email, emailVerified: request.auth.token.email_verified === true,
    // a pastor invitation without a church founds one (the app asks for its details); with one, joins it
    newChurch: inv.kind === 'pastor' && !inv.churchId,
  };
});

/** Creates a church led by `pastor` inside a transaction (invitation redemption and an approved church request). */
function createChurch(tx, pastor, info, status, invitedBy) {
  const ref = db.collection('churches').doc();
  const name = info.name;
  tx.set(ref, {
    name, nameLower: name.toLowerCase(), searchTokens: searchTokens(name, info.city, info.country, info.language),
    about: info.about, city: info.city, country: info.country, language: info.language, website: '', contact: '',
    logoURL: '', coverURL: '', joinPolicy: 'approval', status, pastorUid: pastor.uid, pastorName: pastor.name,
    invitedBy, youtubeChannelId: null, isLive: false, live: null, memberCount: 0, teacherCount: 0, lastPostAt: null,
    verifiedUntil: status === 'active' ? Timestamp.fromMillis(Date.now() + 365 * 86_400_000) : null,
    createdAt: FieldValue.serverTimestamp(),
  });
  tx.set(db.doc(`memberships/${membershipId(ref.id, pastor.uid)}`), {
    churchId: ref.id, uid: pastor.uid, role: 'pastor', status: 'active', displayName: pastor.name,
    createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
  });
  return ref.id;
}

function churchInfo(raw) {
  const d = raw || {};
  return {
    name: cleanText(d.name, 120, 'church name'),
    city: cleanText(d.city, 80, 'city', { required: false }),
    country: cleanText(d.country, 80, 'country', { required: false }),
    language: cleanText(d.language || 'ar', 8, 'language'),
    about: cleanText(d.about, 2000, 'description', { required: false }),
  };
}

/**
 * redeemInvitation({ id, token, church? }) → { churchId, churchStatus, role }
 * Only the invited (verified) email can redeem; once used, revoked or expired it never works again.
 */
exports.redeemInvitation = onCall(async (request) => {
  const c = caller(request, { verified: true });
  await requireOpen(c);
  const cfg = await config();
  const info = request.data && request.data.church ? churchInfo(request.data.church) : null;

  const result = await db.runTransaction(async (tx) => {
    const { ref, inv } = await load(request.data, tx);
    const s = state(inv);
    if (s === 'used') throw new HttpsError('failed-precondition', 'This invitation has already been used.');
    if (s === 'revoked') throw new HttpsError('failed-precondition', 'This invitation was cancelled by the person who sent it.');
    if (s === 'expired') throw new HttpsError('deadline-exceeded', 'This invitation has expired. Ask for a new one.');
    if (inv.email !== c.email) throw new HttpsError('permission-denied', `This invitation is for another email address (${maskEmail(inv.email)}). Sign in with that address.`);

    const done = { status: 'used', usedBy: c.uid, usedAt: FieldValue.serverTimestamp() };
    if (inv.kind === 'pastor' && !inv.churchId) {
      if (!info) throw new HttpsError('invalid-argument', 'Fill in your church details.');
      if (await pastorChurch(c.uid, tx)) throw new HttpsError('failed-precondition', 'You already lead a church on Ask Holy Bible.');
      const status = inv.inviterIsOwner || !cfg.pastorInvitedChurchNeedsApproval ? 'active' : 'pending';
      const churchId = createChurch(tx, c, info, status, inv.invitedBy);
      tx.update(ref, { ...done, churchId });
      audit('invitation.redeemed', c, { invitationId: ref.id, kind: 'pastor', churchId, churchStatus: status }, tx);
      return { churchId, churchStatus: status, role: 'pastor', invitedBy: inv.invitedBy };
    }

    // Joining an existing church as a teacher or as one more of its pastors: the church must still be active and its
    // inviter still one of its pastors (the platform owner, who is not a member, may invite into any church).
    const role = inv.kind;
    const churchRef = db.doc(`churches/${inv.churchId}`);
    const churchSnap = await tx.get(churchRef);
    const inviter = await tx.get(db.doc(`memberships/${membershipId(inv.churchId, inv.invitedBy)}`));
    if (!churchSnap.exists || churchSnap.get('status') !== 'active') throw new HttpsError('failed-precondition', 'This church is not active right now.');
    if (!inv.inviterIsOwner && (!inviter.exists || inviter.get('role') !== 'pastor' || inviter.get('status') !== 'active')) {
      throw new HttpsError('failed-precondition', 'The pastor who sent this invitation no longer serves this church.');
    }
    const mRef = db.doc(`memberships/${membershipId(inv.churchId, c.uid)}`);
    const m = await tx.get(mRef);
    const leads = role === 'pastor' ? await pastorChurch(c.uid, tx) : null;
    if (m.exists && m.get('status') === 'banned') throw new HttpsError('permission-denied', 'You cannot join this church.');
    if (m.exists && m.get('role') === 'pastor' && m.get('status') === 'active') throw new HttpsError('failed-precondition', 'You are already a pastor of this church.');
    if (leads && leads !== inv.churchId) throw new HttpsError('failed-precondition', 'You already serve as the pastor of another church on Ask Holy Bible.');
    tx.set(mRef, {
      churchId: inv.churchId, uid: c.uid, role, status: 'active', displayName: c.name,
      updatedAt: FieldValue.serverTimestamp(), ...(m.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
    }, { merge: true });
    // a church left without a lead pastor (its pastor deleted their account) gets this one
    if (role === 'pastor' && !churchSnap.get('pastorUid')) tx.update(churchRef, { pastorUid: c.uid, pastorName: c.name, needsPastor: FieldValue.delete() });
    tx.update(ref, done);
    audit('invitation.redeemed', c, { invitationId: ref.id, kind: role, churchId: inv.churchId }, tx);
    return { churchId: inv.churchId, churchStatus: 'active', role, invitedBy: inv.invitedBy };
  });

  await notify(result.invitedBy, 'invitationAccepted', { role: result.role, name: c.name, churchId: result.churchId });
  delete result.invitedBy;
  return result;
});

/** revokeInvitation({ id }) — by its inviter or the owner, while it is still unused. */
exports.revokeInvitation = onCall(async (request) => {
  const c = caller(request);
  const id = String((request.data && request.data.id) || '');
  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) throw new HttpsError('not-found', 'Unknown invitation.');
  await db.runTransaction(async (tx) => {
    const ref = db.doc(`invitations/${id}`);
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'Unknown invitation.');
    if (snap.get('invitedBy') !== c.uid && !c.owner) throw new HttpsError('permission-denied', 'Only the person who sent it can cancel this invitation.');
    if (snap.get('status') !== 'pending') throw new HttpsError('failed-precondition', 'This invitation was already used or cancelled.');
    tx.update(ref, { status: 'revoked', revokedBy: c.uid, revokedAt: FieldValue.serverTimestamp() });
    audit('invitation.revoked', c, { invitationId: id }, tx);
  });
  return { ok: true };
});

/**
 * requestChurch({ name, city, country, language, about, contact }) — a church without an invitation asks the owner.
 * It never creates a church by itself (Task1 §10, "Public church requests").
 */
exports.requestChurch = onCall(async (request) => {
  const c = caller(request, { verified: true });
  await requireOpen(c);
  if (!(await config()).churchRequestsEnabled) throw new HttpsError('unavailable', 'New church requests are closed for now. Please try again later.');
  const info = churchInfo(request.data);
  const contact = cleanText(request.data && request.data.contact, 300, 'contact details', { required: false });
  await rateLimit(c.uid, 'churchRequest', 2, 86_400_000, 'You have already sent a request today.');
  const open = await db.collection('churchRequests').where('uid', '==', c.uid).where('status', '==', 'pending').limit(1).get();
  if (!open.empty) throw new HttpsError('already-exists', 'Your earlier request is still being reviewed.');
  const ref = await db.collection('churchRequests').add({ ...info, contact, uid: c.uid, email: c.email, name_of_requester: c.name, status: 'pending', createdAt: FieldValue.serverTimestamp() });
  await audit('churchRequest.created', c, { requestId: ref.id });
  return { id: ref.id };
});

/** reviewChurchRequest({ id, approve, note? }) — the owner approves (the church is created, active) or declines. */
exports.reviewChurchRequest = onCall(async (request) => {
  const c = caller(request);
  if (!c.owner) throw new HttpsError('permission-denied', 'Only the platform owner can do this.');
  const id = String((request.data && request.data.id) || '');
  const approve = request.data && request.data.approve === true;
  const note = cleanText(request.data && request.data.note, 500, 'note', { required: false });
  const out = await db.runTransaction(async (tx) => {
    const ref = db.doc(`churchRequests/${id}`);
    const snap = await tx.get(ref);
    if (!snap.exists || snap.get('status') !== 'pending') throw new HttpsError('failed-precondition', 'This request was already reviewed.');
    const r = snap.data();
    if (!approve) {
      tx.update(ref, { status: 'declined', note, reviewedAt: FieldValue.serverTimestamp(), reviewedBy: c.uid });
      audit('churchRequest.declined', c, { requestId: id }, tx);
      return { uid: r.uid, churchId: null };
    }
    if (await pastorChurch(r.uid, tx)) throw new HttpsError('failed-precondition', 'This person already leads a church.');
    const churchId = createChurch(tx, { uid: r.uid, name: r.name_of_requester }, r, 'active', c.uid);
    tx.update(ref, { status: 'approved', churchId, note, reviewedAt: FieldValue.serverTimestamp(), reviewedBy: c.uid });
    audit('churchRequest.approved', c, { requestId: id, churchId }, tx);
    return { uid: r.uid, churchId };
  });
  await notify(out.uid, approve ? 'churchApproved' : 'churchDeclined', { churchId: out.churchId, note });
  return { churchId: out.churchId };
});

exports._test = { hash, maskEmail };
