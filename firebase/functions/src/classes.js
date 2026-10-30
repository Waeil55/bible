// Church classes (Sunday school, Bible study, catechism…). Who may open, join, admit and read is decided by
// firestore.rules; this file keeps what the app must not write: member counts, notices and clean-up.
const { onDocumentWritten, onDocumentCreated, onDocumentDeleted } = require('firebase-functions/v2/firestore');
const { db, FieldValue, notify } = require('./common');

/** Counts each class's admitted members; tells the teacher about a request and the reader when admitted. */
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
  // One notice per person and class, however often they ask again.
  if (!b && a.status === 'pending') await notify(k.get('teacherId'), 'classRequest', { ...about, name: a.displayName || '' }, `class_${event.params.classId}_${event.params.uid}`);
  if (b && b.status === 'pending' && a.status === 'active') await notify(event.params.uid, 'classApproved', about);
});

/** A new lesson tells everyone admitted to the class (its author excepted). */
exports.onLessonCreated = onDocumentCreated('classes/{classId}/lessons/{lessonId}', async (event) => {
  const l = event.data.data();
  const k = await db.doc(`classes/${event.params.classId}`).get();
  if (!k.exists || k.get('status') !== 'active') return;
  const people = await db.collection(`classes/${event.params.classId}/enrollments`).where('status', '==', 'active').limit(2000).get();
  const about = { classId: event.params.classId, churchId: k.get('churchId'), className: k.get('title'), title: l.title };
  const to = people.docs.map((d) => d.id).filter((uid) => uid !== l.authorId);
  for (let i = 0; i < to.length; i += 100) {
    await Promise.all(to.slice(i, i + 100).map((uid) => notify(uid, 'lesson', about, `lesson_${event.params.lessonId}`)));
  }
});

/** A deleted class takes its enrollments and lessons with it. */
exports.onClassDeleted = onDocumentDeleted('classes/{classId}', async (event) => {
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
