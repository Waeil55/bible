// The classroom inside a class or meeting: what the class studies, live challenges (a quiz everyone answers on their
// phones at once, with a leaderboard), exams, flashcards, raised hands, the class chat, the class feed (posts,
// reactions, comments) and each student's progress (points, streak, badges). firestore.rules decides who may read and
// write what; this file keeps what the app must never write itself: scores, grades, counts, badges, notices and the
// feed items that follow from them.
const { onCall } = require('firebase-functions/v2/https');
const { onDocumentWritten, onDocumentCreated } = require('firebase-functions/v2/firestore');
const { db, FieldValue, HttpsError, caller, membershipOf, notify, rateLimit, cleanText, LINK, requireOpen } = require('./common');

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const kindOf = (d) => (d && d.kind === 'meeting' ? 'meeting' : 'class');
const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);

/** The points for a right answer: 1000 at once, down to 500 at the end of the question's time. */
function pointsFor(right, elapsedMs, limitMs) {
  if (!right) return 0;
  return Math.round(500 + 500 * Math.max(0, Math.min(1, 1 - elapsedMs / limitMs)));
}

/**
 * The badges, each earned once (its test on the progress document). The notable ones also make a feed item, so
 * the class cheers.
 */
const BADGES = {
  first_answer: (p) => p.counts.answers >= 1,
  sharp: (p) => p.counts.right >= 25,
  perfect: (p) => p.counts.perfect >= 1,
  podium: (p) => p.counts.podiums >= 1,
  winner: (p) => p.counts.wins >= 1,
  streak3: (p) => p.streak >= 3,
  streak7: (p) => p.streak >= 7,
  streak30: (p) => p.streak >= 30,
  cards50: (p) => p.counts.cards >= 50,
  cards200: (p) => p.counts.cards >= 200,
  passed: (p) => p.counts.passed >= 1,
  scholar: (p) => p.counts.scholar >= 1,
  curious: (p) => p.counts.hands >= 1,
  voice: (p) => p.counts.chats >= 10,
  friendly: (p) => p.counts.reactions >= 10,
  commenter: (p) => p.counts.comments >= 5,
  reader: (p) => p.counts.studies >= 5,
  points500: (p) => p.points >= 500,
  points2000: (p) => p.points >= 2000,
  points10000: (p) => p.points >= 10000,
};
const NOTABLE = new Set(['winner', 'podium', 'perfect', 'streak7', 'streak30', 'scholar', 'cards200', 'points2000', 'points10000']);

/**
 * A student's progress after some activity (pure, so it can be tested): points added, counts raised, the streak of
 * days with any activity in this class kept (today again: the same; yesterday: one more; a gap: back to one), and the
 * badges now earned. Returns the next document and the badges that are new.
 */
function applyBump(prev, { points = 0, counts = {} }, now = Date.now()) {
  const p = prev || {};
  const today = dayKey(now);
  const yesterday = dayKey(now - 86_400_000);
  const streak = p.lastDay === today ? p.streak || 1 : p.lastDay === yesterday ? (p.streak || 0) + 1 : 1;
  const nextCounts = { ...(p.counts || {}) };
  for (const [k, n] of Object.entries(counts)) nextCounts[k] = (nextCounts[k] || 0) + n;
  const next = { ...p, points: (p.points || 0) + points, streak, lastDay: today, counts: nextCounts, badges: [...(p.badges || [])] };
  const newBadges = Object.keys(BADGES).filter((b) => !next.badges.includes(b) && BADGES[b](next));
  next.badges.push(...newBadges);
  return { next, newBadges };
}

/** The class and the caller's place in it. `member`: may take part; `lead`: its teacher, the pastor or the owner. */
async function placeIn(c, classId, tx) {
  if (typeof classId !== 'string' || !ID.test(classId)) throw new HttpsError('invalid-argument', 'Unknown class.');
  const ref = db.doc(`classes/${classId}`);
  const k = tx ? await tx.get(ref) : await ref.get();
  if (!k.exists) throw new HttpsError('not-found', 'Unknown class.');
  const cls = k.data();
  const m = await membershipOf(cls.churchId, c.uid, tx);
  const role = m && m.status === 'active' ? m.role : null;
  const lead = c.owner || role === 'pastor' || (role === 'teacher' && cls.teacherId === c.uid);
  let member = lead;
  if (!member && role && cls.status === 'active' && cls.churchOk === true) {
    if (kindOf(cls) === 'meeting') member = true;
    else {
      const eRef = ref.collection('enrollments').doc(c.uid);
      const e = tx ? await tx.get(eRef) : await eRef.get();
      member = e.exists && e.get('status') === 'active';
    }
  }
  const name = String((m && m.displayName) || c.name || '').slice(0, 80);
  return { ref, cls, role, lead, member, name };
}

/** A line in the class feed (posts, lessons, the study, challenge results, badges): what the class reacts to and talks about. */
function feedItem(classId, item, id) {
  const col = db.collection(`classes/${classId}/feed`);
  const ref = id ? col.doc(id) : col.doc();
  return ref.set({ reactionCount: 0, commentCount: 0, reactions: {}, ...item, createdAt: FieldValue.serverTimestamp() }, { merge: true });
}

/**
 * Records some activity of a student in a class: points, counts, the streak and any badge earned, in one transaction
 * on their progress document. New badges are told to the student; the notable ones go to the class feed.
 */
async function bump(classId, uid, name, patch) {
  const ref = db.doc(`classes/${classId}/progress/${uid}`);
  const { newBadges } = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const r = applyBump(snap.exists ? snap.data() : null, patch);
    tx.set(ref, { ...r.next, uid, classId, name: name || r.next.name || '', updatedAt: FieldValue.serverTimestamp() });
    return r;
  });
  for (const b of newBadges) {
    await notify(uid, 'classBadge', { classId, badge: b }, `badge_${classId}_${b}`);
    if (NOTABLE.has(b)) await feedItem(classId, { kind: 'badge', refId: b, by: uid, byName: name || '', title: b, text: '' }, `badge_${uid}_${b}`);
  }
  return newBadges;
}

/**
 * answerChallenge({ classId, challengeId, q, choice }) — a student answers the question now open in a live challenge.
 * The answer key never reaches the students: it is read here. Points: 1000 for a right answer at once, down to 500 at
 * the end of the question's time; one answer per question per student.
 */
exports.answerChallenge = onCall(async (request) => {
  const c = caller(request);
  await requireOpen(c);
  const d = request.data || {};
  const q = Number(d.q);
  const choice = Number(d.choice);
  if (typeof d.challengeId !== 'string' || !ID.test(d.challengeId)) throw new HttpsError('invalid-argument', 'Unknown challenge.');
  if (!Number.isInteger(q) || q < 0 || !Number.isInteger(choice) || choice < 0 || choice > 9) throw new HttpsError('invalid-argument', 'Unknown question.');
  const out = await db.runTransaction(async (tx) => {
    const place = await placeIn(c, d.classId, tx);
    if (!place.member) throw new HttpsError('permission-denied', 'Join the class to take part.');
    if (place.lead) throw new HttpsError('failed-precondition', 'The teacher runs the challenge; students answer.');
    const chRef = place.ref.collection('challenges').doc(d.challengeId);
    const [ch, key, mine] = await Promise.all([tx.get(chRef), tx.get(chRef.collection('secret').doc('key')), tx.get(chRef.collection('answers').doc(c.uid))]);
    if (!ch.exists) throw new HttpsError('not-found', 'Unknown challenge.');
    const x = ch.data();
    if (x.mode !== 'live' || x.status !== 'live') throw new HttpsError('failed-precondition', 'This challenge is not running.');
    if (x.current !== q) throw new HttpsError('failed-precondition', 'This question is over.');
    const openedAt = x.questionAt && x.questionAt.toMillis ? x.questionAt.toMillis() : 0;
    const limit = Math.max(5, Math.min(300, Number(x.seconds) || 20)) * 1000;
    // (two extra seconds for the phone's way back to the server)
    const elapsed = Math.max(0, Date.now() - openedAt);
    if (!openedAt || elapsed > limit + 2000) throw new HttpsError('failed-precondition', 'Time is up for this question.');
    const answers = (mine.exists && mine.get('answers')) || {};
    if (answers[q]) return { right: answers[q].right, points: answers[q].points, score: mine.get('score') || 0, again: true };
    const keys = (key.exists && key.get('answers')) || [];
    const right = Number(keys[q]) === choice;
    const points = pointsFor(right, elapsed, limit);
    const progressRef = place.ref.collection('progress').doc(c.uid);
    const progress = await tx.get(progressRef);
    const score = (mine.exists ? mine.get('score') || 0 : 0) + points;
    tx.set(chRef.collection('answers').doc(c.uid), {
      uid: c.uid, name: place.name, answers: { [q]: { choice, right, points, ms: elapsed } }, score, right: FieldValue.increment(right ? 1 : 0),
      count: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    const r = applyBump(progress.exists ? progress.data() : null, { points, counts: { answers: 1, right: right ? 1 : 0 } });
    tx.set(progressRef, { ...r.next, uid: c.uid, classId: d.classId, name: place.name, updatedAt: FieldValue.serverTimestamp() });
    return { right, points, score, newBadges: r.newBadges };
  });
  for (const b of out.newBadges || []) {
    await notify(c.uid, 'classBadge', { classId: d.classId, badge: b }, `badge_${d.classId}_${b}`);
    if (NOTABLE.has(b)) await feedItem(d.classId, { kind: 'badge', refId: b, by: c.uid, byName: c.name, title: b, text: '' }, `badge_${c.uid}_${b}`);
  }
  return { right: out.right, points: out.points, score: out.score, again: out.again || false };
});

/**
 * endChallenge({ classId, challengeId, prize, message }) — the teacher closes a challenge or an exam: the winners are
 * found from the answers, the whole answer key is shown to everyone, the result goes to the class feed, badges are
 * given (winner, podium, a perfect score), and the winners are told about their prize.
 */
exports.endChallenge = onCall(async (request) => {
  const c = caller(request);
  const d = request.data || {};
  if (typeof d.challengeId !== 'string' || !ID.test(d.challengeId)) throw new HttpsError('invalid-argument', 'Unknown challenge.');
  const place = await placeIn(c, d.classId);
  if (!place.lead) throw new HttpsError('permission-denied', 'Only the class teacher or the pastor can do this.');
  const chRef = place.ref.collection('challenges').doc(d.challengeId);
  const [ch, key, rows] = await Promise.all([chRef.get(), chRef.collection('secret').doc('key').get(), chRef.collection('answers').orderBy('score', 'desc').limit(500).get()]);
  if (!ch.exists) throw new HttpsError('not-found', 'Unknown challenge.');
  const x = ch.data();
  if (x.status === 'ended') throw new HttpsError('failed-precondition', 'This challenge has ended already.');
  const prize = cleanText(d.prize, 300, 'prize', { required: false });
  const message = cleanText(d.message, 1000, 'message', { required: false });
  const n = Array.isArray(x.questions) ? x.questions.length : 0;
  const all = rows.docs.map((r) => ({ uid: r.id, name: r.get('name') || '', score: r.get('score') || 0, right: r.get('right') || 0 }));
  const winners = all.slice(0, 3);
  await chRef.update({
    status: 'ended', endedAt: FieldValue.serverTimestamp(), winners, participants: all.length, prize, message,
    reveal: (key.exists && key.get('answers')) || [], current: -1,
  });
  const exam = x.mode === 'exam';
  await feedItem(d.classId, {
    kind: exam ? 'exam' : 'challenge', refId: d.challengeId, by: c.uid, byName: place.name, title: x.title || '', text: message,
    data: { winners, participants: all.length, questions: n, prize },
  }, `${exam ? 'exam' : 'challenge'}_${d.challengeId}`);
  for (let i = 0; i < winners.length; i++) {
    const w = winners[i];
    if (!w.score) continue;
    const counts = { podiums: 1, wins: i === 0 ? 1 : 0, perfect: n >= 3 && w.right === n ? 1 : 0 };
    await bump(d.classId, w.uid, w.name, { points: i === 0 ? 300 : i === 1 ? 200 : 100, counts });
    await notify(w.uid, 'classPrize', { classId: d.classId, challengeId: d.challengeId, title: x.title || '', place: i + 1, prize, message }, `prize_${d.challengeId}`);
  }
  // everyone who did not win but had a perfect score still earns it
  for (const a of all.slice(3)) if (n >= 3 && a.right === n) await bump(d.classId, a.uid, a.name, { counts: { perfect: 1 } });
  return { winners, participants: all.length };
});

/**
 * submitExam({ classId, challengeId, answers }) — a student hands in an exam (a challenge in exam mode): every answer
 * is graded here against the key; the result and the corrections come back and go to the teacher's results.
 */
exports.submitExam = onCall(async (request) => {
  const c = caller(request);
  await requireOpen(c);
  const d = request.data || {};
  if (typeof d.challengeId !== 'string' || !ID.test(d.challengeId)) throw new HttpsError('invalid-argument', 'Unknown exam.');
  const given = Array.isArray(d.answers) ? d.answers.slice(0, 60).map((v) => (Number.isInteger(Number(v)) ? Number(v) : -1)) : [];
  const startedAt = Number(d.startedAt) || 0;
  const out = await db.runTransaction(async (tx) => {
    const place = await placeIn(c, d.classId, tx);
    if (!place.member) throw new HttpsError('permission-denied', 'Join the class to take part.');
    if (place.lead) throw new HttpsError('failed-precondition', 'The teacher sets the exam; students sit it.');
    const chRef = place.ref.collection('challenges').doc(d.challengeId);
    const [ch, key, mine, progress] = await Promise.all([
      tx.get(chRef), tx.get(chRef.collection('secret').doc('key')), tx.get(chRef.collection('answers').doc(c.uid)), tx.get(place.ref.collection('progress').doc(c.uid)),
    ]);
    if (!ch.exists) throw new HttpsError('not-found', 'Unknown exam.');
    const x = ch.data();
    if (x.mode !== 'exam' || x.status !== 'live') throw new HttpsError('failed-precondition', 'This exam is not open.');
    const until = x.openUntil && x.openUntil.toMillis ? x.openUntil.toMillis() : 0;
    if (until && Date.now() > until + 60_000) throw new HttpsError('failed-precondition', 'This exam has closed.');
    if (mine.exists && mine.get('submittedAt')) throw new HttpsError('failed-precondition', 'You have handed in this exam already.');
    const keys = (key.exists && key.get('answers')) || [];
    const n = Array.isArray(x.questions) ? x.questions.length : keys.length;
    const answers = {};
    let right = 0;
    for (let i = 0; i < n; i++) {
      const ok = given[i] != null && given[i] >= 0 && Number(keys[i]) === given[i];
      if (ok) right++;
      answers[i] = { choice: given[i] == null ? -1 : given[i], right: ok, points: ok ? 100 : 0 };
    }
    const score = right * 100;
    const pct = n ? right / n : 0;
    const durationMs = startedAt ? Math.max(0, Math.min(Date.now() - startedAt, 24 * 3_600_000)) : null;
    tx.set(chRef.collection('answers').doc(c.uid), {
      uid: c.uid, name: place.name, answers, score, right, total: n, count: n, durationMs, submittedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
    });
    const r = applyBump(progress.exists ? progress.data() : null, { points: score, counts: { exams: 1, right, answers: n, passed: pct >= 0.6 ? 1 : 0, scholar: pct >= 0.9 ? 1 : 0 } });
    tx.set(place.ref.collection('progress').doc(c.uid), { ...r.next, uid: c.uid, classId: d.classId, name: place.name, updatedAt: FieldValue.serverTimestamp() });
    return { right, total: n, score, key: x.showAnswers === false ? null : keys, newBadges: r.newBadges, teacherId: place.cls.teacherId, title: x.title || '' };
  });
  for (const b of out.newBadges) {
    await notify(c.uid, 'classBadge', { classId: d.classId, badge: b }, `badge_${d.classId}_${b}`);
    if (NOTABLE.has(b)) await feedItem(d.classId, { kind: 'badge', refId: b, by: c.uid, byName: c.name, title: b, text: '' }, `badge_${c.uid}_${b}`);
  }
  await notify(out.teacherId, 'classExamDone', { classId: d.classId, challengeId: d.challengeId, title: out.title, name: c.name, right: out.right, total: out.total }, `exam_${d.challengeId}_${c.uid}`);
  return { right: out.right, total: out.total, score: out.score, key: out.key };
});

/**
 * classActivity({ classId, kind, n }) — a student's own work that the phone reports: flashcards reviewed (5 points
 * each, at most 60 a day count) and the study passage opened (10 points, once a day). Keeps the streak alive.
 */
exports.classActivity = onCall(async (request) => {
  const c = caller(request);
  await requireOpen(c);
  const d = request.data || {};
  const place = await placeIn(c, d.classId);
  if (!place.member) throw new HttpsError('permission-denied', 'Join the class to take part.');
  const n = Math.max(1, Math.min(60, Math.floor(Number(d.n) || 1)));
  const today = dayKey(Date.now());
  if (d.kind === 'cards') {
    const ref = db.doc(`rate/${c.uid}`);
    // how many cards already counted today in this class
    const counted = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const row = (snap.exists && snap.get('classCards')) || {};
      const cur = row.day === today ? row : { day: today, n: {} };
      const had = cur.n[d.classId] || 0;
      const take = Math.max(0, Math.min(n, 60 - had));
      cur.n = { ...cur.n, [d.classId]: had + take };
      tx.set(ref, { classCards: cur }, { merge: true });
      return take;
    });
    const badges = await bump(d.classId, c.uid, place.name, { points: counted * 5, counts: { cards: n } });
    return { points: counted * 5, badges };
  }
  if (d.kind === 'study') {
    const ref = db.doc(`rate/${c.uid}`);
    const first = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const row = (snap.exists && snap.get('classStudy')) || {};
      if (row[d.classId] === today) return false;
      tx.set(ref, { classStudy: { ...row, [d.classId]: today } }, { merge: true });
      return true;
    });
    const badges = await bump(d.classId, c.uid, place.name, { points: first ? 10 : 0, counts: { studies: first ? 1 : 0 } });
    return { points: first ? 10 : 0, badges };
  }
  throw new HttpsError('invalid-argument', 'Unknown activity.');
});

/**
 * sendClassMessage({ classId, text, replyTo }) — a message in the class chat, from a student, the teacher or the
 * pastor. Links from students are refused (as in comments), and messages are rate-limited.
 */
exports.sendClassMessage = onCall(async (request) => {
  const c = caller(request);
  await requireOpen(c);
  const d = request.data || {};
  const place = await placeIn(c, d.classId);
  if (!place.member) throw new HttpsError('permission-denied', 'Join the class to take part.');
  if (place.cls.status !== 'active') throw new HttpsError('failed-precondition', 'This class is closed.');
  const text = cleanText(d.text, 1000, 'message');
  if (!place.lead && LINK.test(text)) throw new HttpsError('invalid-argument', 'Links are not allowed in the class chat.');
  const replyTo = typeof d.replyTo === 'string' && d.replyTo.length <= 80 ? d.replyTo : null;
  await rateLimit(c.uid, 'classChatBurst', 1, 2000, 'Please wait a moment before sending again.');
  await rateLimit(c.uid, 'classChatDay', 400, 86_400_000, 'You have reached today\'s message limit.');
  const role = place.lead ? (place.role === 'pastor' ? 'pastor' : 'teacher') : 'student';
  const ref = await place.ref.collection('chat').add({ uid: c.uid, name: place.name, role, text, replyTo, createdAt: FieldValue.serverTimestamp() });
  if (!place.lead) await bump(d.classId, c.uid, place.name, { points: 2, counts: { chats: 1 } });
  return { id: ref.id };
});

/** A raised hand tells the teacher; raising one counts for the student. */
exports.onHandWritten = onDocumentWritten('classes/{classId}/hands/{uid}', async (event) => {
  const b = event.data.before.exists ? event.data.before.data() : null;
  const a = event.data.after.exists ? event.data.after.data() : null;
  if (!a) return;
  const raised = a.status === 'raised' && (!b || b.status !== 'raised');
  if (!raised) return;
  const k = await db.doc(`classes/${event.params.classId}`).get();
  if (!k.exists) return;
  await notify(k.get('teacherId'), 'classHand', { classId: event.params.classId, className: k.get('title'), name: a.name || '', kind: a.kind || 'question', text: String(a.text || '').slice(0, 140) }, `hand_${event.params.classId}_${event.params.uid}_${Math.floor(Date.now() / 600_000)}`);
  await bump(event.params.classId, event.params.uid, a.name || '', { points: 10, counts: { hands: 1 } });
});

/** Counts reactions on a feed item; a first reaction counts for the one who gave it. */
exports.onClassReactionWritten = onDocumentWritten('classes/{classId}/feed/{itemId}/reactions/{uid}', async (event) => {
  const before = event.data.before.exists ? event.data.before.get('kind') : null;
  const after = event.data.after.exists ? event.data.after.get('kind') : null;
  if (before === after) return;
  const patch = {};
  if (before) patch[`reactions.${before}`] = FieldValue.increment(-1);
  if (after) patch[`reactions.${after}`] = FieldValue.increment(1);
  const total = (after ? 1 : 0) - (before ? 1 : 0);
  if (total) patch.reactionCount = FieldValue.increment(total);
  const itemRef = db.doc(`classes/${event.params.classId}/feed/${event.params.itemId}`);
  await itemRef.update(patch).catch(() => undefined);
  if (!before && after) {
    const item = await itemRef.get();
    const name = event.data.after.get('name') || '';
    await bump(event.params.classId, event.params.uid, name, { points: 2, counts: { reactions: 1 } });
    const to = item.exists && item.get('by');
    if (to && to !== event.params.uid) await notify(to, 'classReactions', { classId: event.params.classId, itemId: event.params.itemId, count: FieldValue.increment(1) }, `creact_${event.params.itemId}_${dayKey(Date.now())}`);
  }
});

/** Counts comments on a feed item, tells the item's author, and counts the comment for its writer. */
exports.onClassCommentWritten = onDocumentWritten('classes/{classId}/feed/{itemId}/comments/{commentId}', async (event) => {
  const before = event.data.before.exists;
  const after = event.data.after.exists ? event.data.after.data() : null;
  const delta = (after ? 1 : 0) - (before ? 1 : 0);
  const itemRef = db.doc(`classes/${event.params.classId}/feed/${event.params.itemId}`);
  if (delta) await itemRef.update({ commentCount: FieldValue.increment(delta) }).catch(() => undefined);
  if (!before && after) {
    const item = await itemRef.get();
    const to = item.exists && item.get('by');
    if (to && to !== after.uid) await notify(to, 'classComment', { classId: event.params.classId, itemId: event.params.itemId, name: after.name || '' });
    await bump(event.params.classId, after.uid, after.name || '', { points: 5, counts: { comments: 1 } });
  }
});

/**
 * The class document: a new study (what the class reads now) goes to the feed and tells the students; a challenge
 * that goes live tells them too (onChallengeWritten).
 */
exports.onClassStudyWritten = onDocumentWritten('classes/{classId}', async (event) => {
  const b = event.data.before.exists ? event.data.before.data() : null;
  const a = event.data.after.exists ? event.data.after.data() : null;
  if (!a || !a.study) return;
  const was = b && b.study ? b.study.setAt : null;
  const now = a.study.setAt;
  if (!now || String(was) === String(now)) return;
  const s = a.study;
  await feedItem(event.params.classId, { kind: 'study', refId: String(now), by: s.by || a.teacherId, byName: a.teacherName || '', title: s.title || '', text: '', data: s }, `study_${now}`);
  if (kindOf(a) !== 'class' || a.status !== 'active') return;
  const people = await db.collection(`classes/${event.params.classId}/enrollments`).where('status', '==', 'active').limit(2000).get();
  const about = { classId: event.params.classId, churchId: a.churchId, className: a.title, title: s.title || '' };
  const to = people.docs.map((d) => d.id).filter((uid) => uid !== s.by);
  for (let i = 0; i < to.length; i += 100) await Promise.all(to.slice(i, i + 100).map((uid) => notify(uid, 'classStudy', about, `study_${event.params.classId}_${now}`)));
});

/** A challenge or exam that opens tells the students, so they take their phones out. */
exports.onChallengeWritten = onDocumentWritten('classes/{classId}/challenges/{challengeId}', async (event) => {
  const b = event.data.before.exists ? event.data.before.data() : null;
  const a = event.data.after.exists ? event.data.after.data() : null;
  if (!a || a.status !== 'live' || (b && b.status === 'live')) return;
  const k = await db.doc(`classes/${event.params.classId}`).get();
  if (!k.exists || k.get('status') !== 'active' || kindOf(k.data()) !== 'class') return;
  const people = await db.collection(`classes/${event.params.classId}/enrollments`).where('status', '==', 'active').limit(2000).get();
  const about = { classId: event.params.classId, churchId: k.get('churchId'), className: k.get('title'), challengeId: event.params.challengeId, title: a.title || '', mode: a.mode || 'live' };
  const kind = a.mode === 'exam' ? 'classExam' : 'classChallenge';
  const to = people.docs.map((d) => d.id).filter((uid) => uid !== a.createdBy);
  for (let i = 0; i < to.length; i += 100) await Promise.all(to.slice(i, i + 100).map((uid) => notify(uid, kind, about, `${kind}_${event.params.challengeId}`)));
});

/** A new lesson or topic is also a line in the class feed, to react to and talk about. */
exports.onLessonFeed = onDocumentCreated('classes/{classId}/lessons/{lessonId}', async (event) => {
  const l = event.data.data();
  await feedItem(event.params.classId, { kind: 'lesson', refId: event.params.lessonId, by: l.authorId, byName: l.authorName || '', title: l.title || '', text: String(l.body || '').slice(0, 600) }, `lesson_${event.params.lessonId}`);
});

exports._applyBump = applyBump;
exports._pointsFor = pointsFor;
exports._BADGES = Object.keys(BADGES);
