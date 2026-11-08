// Comments, reactions, reports and moderation (Task1 §17, §22). Counters are kept here, never by the app, so nobody
// can forge them; comments go through addComment so length, links, membership and rate limits are checked.
const { onCall } = require('firebase-functions/v2/https');
const { onDocumentWritten, onDocumentCreated, onDocumentDeleted } = require('firebase-functions/v2/firestore');
const { getStorage } = require('firebase-admin/storage');
const {
  db, FieldValue, HttpsError, config, caller, requireOpen, membershipOf, audit, rateLimit, notify, cleanText, LINK, searchTokens,
} = require('./common');
const { _leaveChurchClasses } = require('./classes');

const PATH = /^posts\/([A-Za-z0-9_-]{1,64})(?:\/comments\/([A-Za-z0-9_-]{1,64}))?$/;
const day = () => new Date().toISOString().slice(0, 10).replace(/-/g, '');

/** addComment({ postId, text, parentId? }) → { id } — a comment or a one-level reply by a member of the post's church. */
exports.addComment = onCall(async (request) => {
  const c = caller(request, { verified: true });
  await requireOpen(c);
  const cfg = await config();
  if (!cfg.commentsEnabled && !c.owner) throw new HttpsError('unavailable', 'Comments are closed for now. Please try again later.');
  const postId = String((request.data && request.data.postId) || '');
  const parentId = request.data && request.data.parentId ? String(request.data.parentId) : null;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(postId) || (parentId && !/^[A-Za-z0-9_-]{1,64}$/.test(parentId))) throw new HttpsError('invalid-argument', 'Unknown post.');
  const text = cleanText(request.data && request.data.text, 2000, 'comment');

  const post = await db.doc(`posts/${postId}`).get();
  if (!post.exists || post.get('status') !== 'visible' || post.get('churchOk') !== true) throw new HttpsError('not-found', 'This post is not available.');
  const p = post.data();
  const m = await membershipOf(p.churchId, c.uid);
  const role = m && m.status === 'active' ? m.role : null;
  if (!role) throw new HttpsError('permission-denied', 'Join this church to comment on its posts.');
  if (p.visibility === 'teachers' && role === 'member') throw new HttpsError('permission-denied', 'This post is for teachers only.');
  // Links are a common way to spread spam and malicious pages: only the church's pastor and teachers may post them.
  if (role === 'member' && LINK.test(text)) throw new HttpsError('invalid-argument', 'Links are not allowed in comments.');
  if (parentId) {
    const parent = await db.doc(`posts/${postId}/comments/${parentId}`).get();
    if (!parent.exists || parent.get('parentId')) throw new HttpsError('invalid-argument', 'You can reply to a comment, not to a reply.');
  }
  await rateLimit(c.uid, 'commentBurst', 1, cfg.commentCooldownSeconds * 1000, 'Please wait a few seconds before commenting again.');
  await rateLimit(c.uid, 'commentDay', cfg.commentsPerDay, 86_400_000, 'You have reached today\'s comment limit.');

  const ref = await db.collection(`posts/${postId}/comments`).add({
    authorId: c.uid, authorName: (m && m.displayName) || c.name, authorRole: role, text, parentId, status: 'visible',
    createdAt: FieldValue.serverTimestamp(),
  });
  return { id: ref.id };
});

/** Counts comments on their post, and tells the post's author or the replied-to person (never about their own). */
exports.onCommentWritten = onDocumentWritten('posts/{postId}/comments/{commentId}', async (event) => {
  const before = event.data.before.exists ? event.data.before.data() : null;
  const after = event.data.after.exists ? event.data.after.data() : null;
  const shown = (d) => Boolean(d && d.status === 'visible');
  const delta = (shown(after) ? 1 : 0) - (shown(before) ? 1 : 0);
  const postRef = db.doc(`posts/${event.params.postId}`);
  if (delta) await postRef.update({ commentCount: FieldValue.increment(delta) }).catch(() => undefined);
  if (!before && after) {
    const post = await postRef.get();
    if (!post.exists) return;
    let to = post.get('authorId');
    let kind = 'comment';
    if (after.parentId) {
      const parent = await db.doc(`posts/${event.params.postId}/comments/${after.parentId}`).get();
      if (parent.exists) { to = parent.get('authorId'); kind = 'reply'; }
    }
    if (to && to !== after.authorId) await notify(to, kind, { postId: event.params.postId, churchId: post.get('churchId'), name: after.authorName });
  }
});

/** Keeps each post's reaction totals; one notification per post per day for its author, however many react. */
exports.onReactionWritten = onDocumentWritten('posts/{postId}/reactions/{uid}', async (event) => {
  const before = event.data.before.exists ? event.data.before.get('kind') : null;
  const after = event.data.after.exists ? event.data.after.get('kind') : null;
  if (before === after) return;
  const patch = {};
  if (before) patch[`reactions.${before}`] = FieldValue.increment(-1);
  if (after) patch[`reactions.${after}`] = FieldValue.increment(1);
  const total = (after ? 1 : 0) - (before ? 1 : 0);
  if (total) patch.reactionCount = FieldValue.increment(total);
  const postRef = db.doc(`posts/${event.params.postId}`);
  await postRef.update(patch).catch(() => undefined);
  if (!before && after) {
    const post = await postRef.get();
    const author = post.exists && post.get('authorId');
    if (author && author !== event.params.uid) {
      await notify(author, 'reactions', { postId: event.params.postId, churchId: post.get('churchId'), count: FieldValue.increment(1) }, `react_${event.params.postId}_${day()}`);
    }
  }
});

/**
 * A new post updates its church's "last post" time (the app shows new posts from it without a fan-out to members).
 * An announcement is a pastor's or a teacher's word to their church, so it also goes to the notifications (and from
 * there to the phones) of that church's people only: every active member, or only its pastors and teachers when it is
 * for them. Each pastor or teacher has a number of these a day (config announcementsPerDay); past it, the
 * announcement still shows in the church, without notices.
 */
exports.onPostCreated = onDocumentCreated('posts/{postId}', async (event) => {
  const p = event.data.data();
  await db.doc(`churches/${p.churchId}`).update({ lastPostAt: FieldValue.serverTimestamp() }).catch(() => undefined);
  if (p.kind !== 'announcement' || p.status !== 'visible' || !p.churchOk) return;
  const author = await membershipOf(p.churchId, p.authorId);
  if (!author || author.status !== 'active' || !['pastor', 'teacher'].includes(author.role)) return;
  const cfg = await config();
  try {
    await rateLimit(p.authorId, 'announceDay', cfg.announcementsPerDay, 86_400_000);
  } catch {
    return;
  }
  const people = await db.collection('memberships').where('churchId', '==', p.churchId).where('status', '==', 'active').limit(5000).get();
  const to = people.docs
    .filter((d) => p.visibility !== 'teachers' || ['pastor', 'teacher'].includes(d.get('role')))
    .map((d) => d.get('uid'))
    .filter((uid) => uid && uid !== p.authorId);
  const about = {
    postId: event.params.postId, churchId: p.churchId, churchName: p.churchName || '', text: String(p.text || '').slice(0, 300),
    name: String(author.displayName || p.authorName || '').slice(0, 80), role: author.role,
  };
  for (let i = 0; i < to.length; i += 100) {
    await Promise.all(to.slice(i, i + 100).map((uid) => notify(uid, 'announcement', about, `ann_${event.params.postId}`)));
  }
});

/** A deleted post takes its photos, comments and reactions with it (stories expire the same way). */
exports.onPostDeleted = onDocumentDeleted('posts/{postId}', async (event) => {
  const p = event.data.data();
  await db.recursiveDelete(db.doc(`posts/${event.params.postId}`)).catch(() => undefined);
  await getStorage().bucket().deleteFiles({ prefix: `media/${p.churchId}/${event.params.postId}/` }).catch(() => undefined);
});

/**
 * A new report: the backend files it under the church the reported item really belongs to (so that church's pastor
 * sees it), and hides the item once enough different people have reported it (config: autoHideReports).
 */
exports.onReportCreated = onDocumentCreated('reports/{id}', async (event) => {
  const r = event.data.data();
  const cfg = await config();
  let churchId = null;
  const m = String(r.target).match(PATH);
  if (m) {
    const post = await db.doc(`posts/${m[1]}`).get();
    churchId = post.exists ? post.get('churchId') : null;
  } else if (r.target.startsWith('churches/')) {
    churchId = r.target.split('/')[1];
  }
  await event.data.ref.update({ churchId, status: 'open' });
  if (!m || !cfg.autoHideReports) return;
  const reports = await db.collection('reports').where('target', '==', r.target).where('status', '==', 'open').get();
  const people = new Set(reports.docs.map((d) => d.get('reporterId')));
  if (people.size >= cfg.autoHideReports) {
    await db.doc(r.target).update({ status: 'hidden', hiddenBy: 'reports' }).catch(() => undefined);
    await db.collection('moderationActions').add({ target: r.target, action: 'hide', by: 'system', reason: `${people.size} reports`, at: FieldValue.serverTimestamp() });
  }
  const owners = (await db.doc('config/owners').get()).get('uids') || [];
  if (r.category === 'minor-safety' || r.category === 'illegal') await Promise.all(owners.map((uid) => notify(uid, 'urgentReport', { reportId: event.params.id })));
});

/** Whether the caller may moderate the church a target belongs to (its pastor, or the owner); returns the target. */
async function moderationTarget(c, target) {
  const m = String(target || '').match(PATH);
  if (!m) throw new HttpsError('invalid-argument', 'Unknown item.');
  const post = await db.doc(`posts/${m[1]}`).get();
  if (!post.exists) throw new HttpsError('not-found', 'This item no longer exists.');
  const churchId = post.get('churchId');
  if (!c.owner) {
    const mem = await membershipOf(churchId, c.uid);
    if (!mem || mem.status !== 'active' || mem.role !== 'pastor') throw new HttpsError('permission-denied', 'Only this church\'s pastor can moderate it.');
  }
  return { churchId, ref: db.doc(target) };
}

/**
 * moderate({ target, action: 'hide' | 'restore' | 'remove', reason }) — the pastor of the item's church or the owner.
 * Removing keeps the record (for appeals and the audit trail) but it is never shown again; open reports are closed.
 */
exports.moderate = onCall(async (request) => {
  const c = caller(request);
  const d = request.data || {};
  if (!['hide', 'restore', 'remove'].includes(d.action)) throw new HttpsError('invalid-argument', 'Unknown action.');
  const reason = cleanText(d.reason, 500, 'reason', { required: false });
  const { churchId, ref } = await moderationTarget(c, d.target);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'This item no longer exists.');
  if (snap.get('status') === 'removed' && !c.owner) throw new HttpsError('permission-denied', 'Only the platform owner can change a removed item.');
  const status = { hide: 'hidden', restore: 'visible', remove: 'removed' }[d.action];
  await ref.update({ status, moderatedBy: c.uid, moderatedAt: FieldValue.serverTimestamp() });
  await db.collection('moderationActions').add({ target: d.target, churchId, action: d.action, reason, by: c.uid, at: FieldValue.serverTimestamp() });
  const open = await db.collection('reports').where('target', '==', d.target).where('status', '==', 'open').get();
  const batch = db.batch();
  open.docs.forEach((r) => batch.update(r.ref, { status: 'resolved', resolution: d.action, resolvedBy: c.uid, resolvedAt: FieldValue.serverTimestamp() }));
  await batch.commit();
  await audit(`moderation.${d.action}`, c, { target: d.target, churchId });
  return { ok: true, resolvedReports: open.size };
});

/** resolveReport({ id, resolution: 'dismissed' }) — closes a report without acting on the item. */
exports.resolveReport = onCall(async (request) => {
  const c = caller(request);
  const id = String((request.data && request.data.id) || '');
  const snap = await db.doc(`reports/${id}`).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Unknown report.');
  if (!c.owner) {
    const mem = snap.get('churchId') && (await membershipOf(snap.get('churchId'), c.uid));
    if (!mem || mem.status !== 'active' || mem.role !== 'pastor') throw new HttpsError('permission-denied', 'Only this church\'s pastor or the owner can close this report.');
  }
  await snap.ref.update({ status: 'resolved', resolution: 'dismissed', resolvedBy: c.uid, resolvedAt: FieldValue.serverTimestamp() });
  await audit('report.dismissed', c, { reportId: id });
  return { ok: true };
});

/** Member and teacher counts on each church, kept by the backend; someone who leaves or is banned leaves its classes. */
exports.onMembershipWritten = onDocumentWritten('memberships/{id}', async (event) => {
  const b = event.data.before.exists ? event.data.before.data() : null;
  const a = event.data.after.exists ? event.data.after.data() : null;
  const churchId = (a || b).churchId;
  const active = (d) => Boolean(d && d.status === 'active');
  const teacher = (d) => active(d) && d.role === 'teacher';
  if (b && (!a || a.status === 'banned')) await _leaveChurchClasses(churchId, b.uid);
  const dm = (active(a) ? 1 : 0) - (active(b) ? 1 : 0);
  const dt = (teacher(a) ? 1 : 0) - (teacher(b) ? 1 : 0);
  if (!dm && !dt) return;
  await db.doc(`churches/${churchId}`).update({ memberCount: FieldValue.increment(dm), teacherCount: FieldValue.increment(dt) }).catch(() => undefined);
});

/**
 * When a church changes: its search words follow its name and place, and when it is suspended or restored every one of
 * its posts and videos follows (churchOk), so public lists never show a suspended church's content.
 */
exports.onChurchWritten = onDocumentWritten('churches/{churchId}', async (event) => {
  const b = event.data.before.exists ? event.data.before.data() : null;
  const a = event.data.after.exists ? event.data.after.data() : null;
  if (!a) return;
  const ref = event.data.after.ref;
  if (!b || a.name !== b.name || a.city !== b.city || a.country !== b.country || a.language !== b.language) {
    const tokens = searchTokens(a.name, a.city, a.country, a.language);
    if (JSON.stringify(tokens) !== JSON.stringify(a.searchTokens) || a.nameLower !== String(a.name).toLowerCase()) {
      await ref.update({ searchTokens: tokens, nameLower: String(a.name).toLowerCase() });
    }
  }
  // A new name (only the owner gives one) reaches everything that shows it.
  if (b && a.name !== b.name) {
    for (const col of ['posts', 'videos', 'classes']) {
      const docs = await db.collection(col).where('churchId', '==', event.params.churchId).get();
      for (let i = 0; i < docs.size; i += 400) {
        const batch = db.batch();
        docs.docs.slice(i, i + 400).forEach((d) => batch.update(d.ref, { churchName: a.name }));
        await batch.commit();
      }
    }
  }
  const okBefore = Boolean(b && b.status === 'active');
  const okAfter = a.status === 'active';
  if (b && okBefore !== okAfter) {
    for (const col of ['posts', 'videos', 'classes']) {
      const docs = await db.collection(col).where('churchId', '==', event.params.churchId).get();
      for (let i = 0; i < docs.size; i += 400) {
        const batch = db.batch();
        docs.docs.slice(i, i + 400).forEach((d) => batch.update(d.ref, { churchOk: okAfter }));
        await batch.commit();
      }
    }
  }
});
