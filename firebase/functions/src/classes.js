// Church classes and meetings. A class (kind 'class', a Sunday school class) belongs to its teacher, and its students
// join with a 4–6 digit code; a meeting (kind 'meeting') is open to every member of its church, with no code and no
// join step. Who may open, read and write what is decided by firestore.rules; this file keeps what the app must not
// write: the codes (checked here, with a limit on wrong tries), member counts, notices and clean-up.
const crypto = require('crypto');
const { onCall } = require('firebase-functions/v2/https');
const { onDocumentWritten, onDocumentCreated, onDocumentDeleted } = require('firebase-functions/v2/firestore');
const { db, FieldValue, HttpsError, audit, caller, config, membershipOf, notify, rateLimit, requireChurchRole, requireOpen } = require('./common');

/** A class document without a kind is an older class: a class, never a meeting. */
const kindOf = (d) => (d && d.kind === 'meeting' ? 'meeting' : 'class');
/** classCodes/{churchId}_{code}: one per code, so a code is unique within its church (backend only, see rules). */
const codeRef = (churchId, code) => db.doc(`classCodes/${churchId}_${code}`);
const ID = /^[A-Za-z0-9_-]{1,64}$/;
/** Digits as typed, Arabic-Indic and Persian digits included (٤٨٢٩ → 4829); spaces and dashes dropped. */
const digits = (v) => String(v == null ? '' : v)
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
  .replace(/[\s-]/g, '');

/**
 * newClassCode({ classId, length }) — the class's own teacher or the church's pastor makes a new join code of 4, 5 or
 * 6 digits (6 when not given). The old code stops working at once. The code is kept where only the class's leaders
 * can read it (classes/{id}/secret/code) and in the backend's lookup (classCodes).
 */
exports.newClassCode = onCall(async (request) => {
  const c = caller(request);
  const d = request.data || {};
  const classId = d.classId;
  const length = d.length == null ? 6 : Number(d.length);
  if (typeof classId !== 'string' || !ID.test(classId)) throw new HttpsError('invalid-argument', 'Unknown class.');
  if (![4, 5, 6].includes(length)) throw new HttpsError('invalid-argument', 'A code has 4, 5 or 6 digits.');
  await rateLimit(c.uid, 'classCodeNew', 20, 3_600_000, 'Too many new codes. Try again in an hour.');
  const ref = db.doc(`classes/${classId}`);
  const secretRef = ref.collection('secret').doc('code');
  const result = await db.runTransaction(async (tx) => {
    const k = await tx.get(ref);
    if (!k.exists) throw new HttpsError('not-found', 'Unknown class.');
    const cls = k.data();
    if (kindOf(cls) !== 'class') throw new HttpsError('failed-precondition', 'A meeting has no code: it is open to every member of the church.');
    const { membership } = await requireChurchRole(c, cls.churchId, ['pastor', 'teacher'], tx);
    if (membership && membership.role === 'teacher' && cls.teacherId !== c.uid) {
      throw new HttpsError('permission-denied', 'Only the class\'s own teacher or the pastor can do this.');
    }
    const old = await tx.get(secretRef);
    const oldCode = old.exists ? old.get('code') : null;
    let code = null;
    for (let i = 0; i < 16 && !code; i++) {
      const candidate = String(crypto.randomInt(0, 10 ** length)).padStart(length, '0');
      if (candidate === oldCode) continue;
      if (!(await tx.get(codeRef(cls.churchId, candidate))).exists) code = candidate;
    }
    if (!code) throw new HttpsError('resource-exhausted', 'No free code of this length in this church. Try a longer code.');
    if (oldCode) tx.delete(codeRef(cls.churchId, oldCode));
    tx.set(codeRef(cls.churchId, code), { classId, churchId: cls.churchId, createdAt: FieldValue.serverTimestamp() });
    tx.set(secretRef, { code, length, churchId: cls.churchId, updatedBy: c.uid, updatedAt: FieldValue.serverTimestamp() });
    return { code, churchId: cls.churchId };
  });
  await audit('class.code', c, { classId, churchId: result.churchId });
  return { code: result.code };
});

/**
 * One try at a code, counted before the code is looked up, in a transaction, so many requests sent at the same moment
 * are all counted. A right code gives its try back (giveBack): only wrong tries use up the limit.
 */
async function takeTry(uid) {
  const cfg = await config();
  const ref = db.doc(`rate/${uid}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();
    const list = ((snap.exists && snap.get('classCodeTries')) || []).filter((t) => now - t < 86_400_000);
    const recent = list.filter((t) => now - t < 15 * 60_000).length;
    if (recent >= cfg.classCodeTries || list.length >= cfg.classCodeTriesPerDay) {
      throw new HttpsError('resource-exhausted', 'Too many wrong codes. Try again later.');
    }
    list.push(now);
    tx.set(ref, { classCodeTries: list }, { merge: true });
    return now;
  });
}
const giveBack = (uid, at) => db.doc(`rate/${uid}`).update({ classCodeTries: FieldValue.arrayRemove(at) }).catch(() => undefined);

/**
 * joinClass({ churchId, code }) — an active member of the church joins the class whose code this is. Wrong codes are
 * limited per person (config: classCodeTries per 15 minutes, classCodeTriesPerDay). Returns the class, so the app can
 * open it.
 */
exports.joinClass = onCall(async (request) => {
  const c = caller(request);
  await requireOpen(c);
  const d = request.data || {};
  const churchId = d.churchId;
  const code = digits(d.code);
  if (typeof churchId !== 'string' || !ID.test(churchId)) throw new HttpsError('invalid-argument', 'Unknown church.');
  if (!/^\d{4,6}$/.test(code)) throw new HttpsError('invalid-argument', 'The code is 4 to 6 digits.');
  const m = await membershipOf(churchId, c.uid);
  if (!m || m.status !== 'active') throw new HttpsError('failed-precondition', 'Join the church first, then its classes.');

  const at = await takeTry(c.uid);
  const look = await codeRef(churchId, code).get();
  if (!look.exists) throw new HttpsError('not-found', 'This code is not right. Check it with your teacher.');
  const classId = look.get('classId');
  const ref = db.doc(`classes/${classId}`);
  const out = await db.runTransaction(async (tx) => {
    const k = await tx.get(ref);
    const mine = await tx.get(ref.collection('enrollments').doc(c.uid));
    const now = await membershipOf(churchId, c.uid, tx);
    const cls = k.exists ? k.data() : null;
    if (!cls || cls.churchId !== churchId || kindOf(cls) !== 'class') throw new HttpsError('not-found', 'This code is not right. Check it with your teacher.');
    if (cls.status !== 'active' || cls.churchOk !== true) throw new HttpsError('failed-precondition', 'This class is closed.');
    if (!now || now.status !== 'active') throw new HttpsError('failed-precondition', 'Join the church first, then its classes.');
    const about = { classId, title: cls.title };
    // Its own teacher and the pastor lead the class already; someone admitted stays as they are.
    if (cls.teacherId === c.uid || now.role === 'pastor') return { ...about, already: true };
    if (mine.exists && mine.get('status') === 'active') return { ...about, already: true };
    const displayName = String(now.displayName || c.name || '').slice(0, 80);
    if (mine.exists) tx.update(mine.ref, { status: 'active', via: 'code' });
    else tx.set(mine.ref, { uid: c.uid, churchId, displayName, status: 'active', via: 'code', createdAt: FieldValue.serverTimestamp() });
    return { ...about, already: false };
  });
  await giveBack(c.uid, at);
  return out;
});

/** Counts each class's admitted members; tells the teacher who joined (or asked) and the reader when admitted. */
exports.onEnrollmentWritten = onDocumentWritten('classes/{classId}/enrollments/{uid}', async (event) => {
  const b = event.data.before.exists ? event.data.before.data() : null;
  const a = event.data.after.exists ? event.data.after.data() : null;
  const active = (d) => Boolean(d && d.status === 'active');
  const delta = (active(a) ? 1 : 0) - (active(b) ? 1 : 0);
  const ref = db.doc(`classes/${event.params.classId}`);
  if (delta) await ref.update({ memberCount: FieldValue.increment(delta) }).catch(() => undefined);
  if (!a) return;
  const k = await ref.get();
  if (!k.exists) return;
  const about = { classId: event.params.classId, churchId: k.get('churchId'), className: k.get('title') };
  // One notice per person and class, however often they come and go.
  const once = `class_${event.params.classId}_${event.params.uid}`;
  if (!active(b) && active(a) && a.via === 'code') await notify(k.get('teacherId'), 'classJoined', { ...about, name: a.displayName || '' }, once);
  else if (!b && a.status === 'pending') await notify(k.get('teacherId'), 'classRequest', { ...about, name: a.displayName || '' }, once);
  else if (b && b.status === 'pending' && a.status === 'active') await notify(event.params.uid, 'classApproved', about);
});

/**
 * A new lesson tells everyone admitted to the class (its author excepted). A meeting's topics send no notices: a
 * meeting is the whole church's, and the pastor tells everyone through an announcement when it matters.
 */
exports.onLessonCreated = onDocumentCreated('classes/{classId}/lessons/{lessonId}', async (event) => {
  const l = event.data.data();
  const k = await db.doc(`classes/${event.params.classId}`).get();
  if (!k.exists || k.get('status') !== 'active' || kindOf(k.data()) !== 'class') return;
  const people = await db.collection(`classes/${event.params.classId}/enrollments`).where('status', '==', 'active').limit(2000).get();
  const about = { classId: event.params.classId, churchId: k.get('churchId'), className: k.get('title'), title: l.title };
  const to = people.docs.map((d) => d.id).filter((uid) => uid !== l.authorId);
  for (let i = 0; i < to.length; i += 100) {
    await Promise.all(to.slice(i, i + 100).map((uid) => notify(uid, 'lesson', about, `lesson_${event.params.lessonId}`)));
  }
});

/** A deleted class takes its code, enrollments and lessons with it. */
exports.onClassDeleted = onDocumentDeleted('classes/{classId}', async (event) => {
  const codes = await db.collection('classCodes').where('classId', '==', event.params.classId).get();
  await Promise.all(codes.docs.map((d) => d.ref.delete()));
  await db.recursiveDelete(db.doc(`classes/${event.params.classId}`)).catch(() => undefined);
});

/**
 * Someone who leaves a church, is removed or is banned leaves its classes too (called from onMembershipWritten, so an
 * account deletion, which removes the memberships, also empties the classes).
 */
exports._leaveChurchClasses = async (churchId, uid) => {
  const rows = await db.collectionGroup('enrollments').where('uid', '==', uid).where('churchId', '==', churchId).get();
  for (let i = 0; i < rows.size; i += 400) {
    const batch = db.batch();
    rows.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
};
