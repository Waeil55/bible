// Firestore and Storage rules (firestore.rules, storage.rules) in the emulators: run with `npm test` in firebase/.
// Most checks are refusals: the things Task1 §21 says users must never be able to do.
const { test, before, after, beforeEach } = require('node:test');
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, collectionGroup, query, where, orderBy, getDocs, serverTimestamp, Timestamp,
} = require('firebase/firestore');
const { ref: sref, uploadBytes, getBytes } = require('firebase/storage');

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-askholybible',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8') },
    storage: { rules: fs.readFileSync(path.join(__dirname, '..', 'storage.rules'), 'utf8') },
  });
});
after(() => env.cleanup());

// Church A (active, approval) with a pastor, a teacher, a member, a pending member and a banned member; church B
// (active, open, another pastor); church S (suspended). Posts in A at each visibility.
beforeEach(async () => {
  await env.clearFirestore();
  await env.clearStorage();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const put = (p, d) => setDoc(doc(db, p), d);
    await put('churches/A', { name: 'St. Mark', status: 'active', joinPolicy: 'approval', about: '' });
    await put('churches/B', { name: 'St. George', status: 'active', joinPolicy: 'open', about: '' });
    await put('churches/S', { name: 'Suspended', status: 'suspended', joinPolicy: 'open', about: '' });
    await put('churchPrivate/A', { notes: 'verification evidence' });
    const m = (c, uid, role, status = 'active') => put(`memberships/${c}_${uid}`, { churchId: c, uid, role, status });
    await m('A', 'pastorA', 'pastor'); await m('A', 'teacherA', 'teacher'); await m('A', 'memberA', 'member');
    await m('A', 'pendingA', 'member', 'pending'); await m('A', 'bannedA', 'member', 'banned');
    await m('B', 'pastorB', 'pastor');
    const post = (id, visibility, extra = {}) => put(`posts/${id}`, { churchId: 'A', authorId: 'teacherA', kind: 'post', visibility, text: 'hi', status: 'visible', churchOk: true, createdAt: Timestamp.now(), ...extra });
    await post('pub', 'public'); await post('mem', 'members'); await post('tch', 'teachers'); await post('hid', 'members', { status: 'hidden' });
    await post('gone', 'public', { status: 'removed' });
    await put('posts/sus', { churchId: 'S', authorId: 'x', kind: 'post', visibility: 'public', text: 'hi', status: 'visible', churchOk: false, createdAt: Timestamp.now() });
    await put('invitations/i1', { email: 'x@y.z', kind: 'pastor', invitedBy: 'pastorA', tokenHash: 'h' });
    await put('invitations/i2', { email: 'x@y.z', kind: 'pastor', invitedBy: 'pastorB', tokenHash: 'h' });
    await put('videos/v1', { churchId: 'A', churchOk: true, available: true, title: 'Sunday' });
    await put('videos/v2', { churchId: 'S', churchOk: false, available: true, title: 'Hidden' });
    await put('users/memberA/notifications/n1', { kind: 'reply', read: false });
    await put('reports/r0', { reporterId: 'x', target: 'posts/mem', category: 'abuse', churchId: 'A', status: 'open' });
    await put('auditEvents/e0', { event: 'x' });
    await put('config/platform', { aiEnabled: true });
    await put('config/owners', { uids: ['owner'] });
  });
});

const as = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
const asOwner = () => env.authenticatedContext('owner', { owner: true }).firestore();
const newPost = (author, extra = {}) => ({ churchId: 'A', authorId: author, kind: 'post', visibility: 'members', text: 'x', status: 'visible', churchOk: true, createdAt: serverTimestamp(), ...extra });

// --- roles: nobody promotes themselves ---
test('a user cannot make themselves pastor or teacher, or approve their own membership', async () => {
  await assertFails(setDoc(doc(as('eve'), 'memberships/A_eve'), { churchId: 'A', uid: 'eve', role: 'pastor', status: 'active' }));
  await assertFails(setDoc(doc(as('eve'), 'memberships/A_eve'), { churchId: 'A', uid: 'eve', role: 'teacher', status: 'pending' }));
  await assertFails(setDoc(doc(as('eve'), 'memberships/A_eve'), { churchId: 'A', uid: 'eve', role: 'member', status: 'active' }));
  await assertFails(updateDoc(doc(as('pendingA'), 'memberships/A_pendingA'), { status: 'active' }));
  await assertFails(updateDoc(doc(as('memberA'), 'memberships/A_memberA'), { role: 'pastor' }));
  await assertFails(updateDoc(doc(as('teacherA'), 'memberships/A_memberA'), { role: 'teacher' }));
  await assertFails(updateDoc(doc(as('pastorA'), 'memberships/A_memberA'), { role: 'teacher' })); // through the backend only
});

test('joining: pending in an approval church, active at once in an open one, never in a suspended one', async () => {
  await assertSucceeds(setDoc(doc(as('eve'), 'memberships/A_eve'), { churchId: 'A', uid: 'eve', role: 'member', status: 'pending', displayName: 'Eve' }));
  await assertSucceeds(setDoc(doc(as('eve'), 'memberships/B_eve'), { churchId: 'B', uid: 'eve', role: 'member', status: 'active' }));
  await assertFails(setDoc(doc(as('eve'), 'memberships/A_bob'), { churchId: 'A', uid: 'bob', role: 'member', status: 'pending' }));
  await assertFails(setDoc(doc(as('eve'), 'memberships/S_eve'), { churchId: 'S', uid: 'eve', role: 'member', status: 'pending' }));
});

test('leaving: members and teachers may leave; a pastor cannot, and a ban cannot be erased by leaving', async () => {
  await assertSucceeds(deleteDoc(doc(as('memberA'), 'memberships/A_memberA')));
  await assertSucceeds(deleteDoc(doc(as('teacherA'), 'memberships/A_teacherA')));
  await assertFails(deleteDoc(doc(as('pastorA'), 'memberships/A_pastorA')));
  await assertFails(deleteDoc(doc(as('bannedA'), 'memberships/A_bannedA')));
  await assertFails(deleteDoc(doc(as('memberA'), 'memberships/A_pendingA')));
});

test('membership lists are private to the church\'s pastor and teachers', async () => {
  await assertSucceeds(getDocs(query(collection(as('pastorA'), 'memberships'), where('churchId', '==', 'A'))));
  await assertFails(getDocs(query(collection(as('memberA'), 'memberships'), where('churchId', '==', 'A'))));
  await assertFails(getDocs(query(collection(as('pastorB'), 'memberships'), where('churchId', '==', 'A'))));
  await assertSucceeds(getDoc(doc(as('memberA'), 'memberships/A_memberA')));
});

test('a user profile cannot carry role fields, and nobody reads someone else\'s', async () => {
  await assertFails(setDoc(doc(as('eve'), 'users/eve'), { displayName: 'Eve', owner: true }));
  await assertSucceeds(setDoc(doc(as('eve'), 'users/eve'), { displayName: 'Eve', preferredChurchId: 'A' }));
  await assertFails(updateDoc(doc(as('eve'), 'users/eve'), { role: 'pastor' }));
  await assertFails(setDoc(doc(as('eve'), 'users/bob'), { displayName: 'Bob' }));
  await assertFails(getDoc(doc(as('bob'), 'users/eve')));
  // choosing a preferred church grants nothing: Eve still cannot see A's members-only posts
  await assertFails(getDoc(doc(as('eve'), 'posts/mem')));
});

// --- churches ---
test('nobody creates an official church from the app, and a pastor cannot change another church', async () => {
  await assertFails(setDoc(doc(as('eve'), 'churches/X'), { name: 'Fake', status: 'active' }));
  await assertFails(setDoc(doc(as('pastorA'), 'churches/X'), { name: 'Mine', status: 'active' }));
  await assertFails(updateDoc(doc(as('pastorB'), 'churches/A'), { about: 'taken over' }));
  await assertFails(updateDoc(doc(as('pastorA'), 'churches/A'), { status: 'active', verifiedUntil: 99 }));
  await assertFails(updateDoc(doc(as('pastorA'), 'churches/A'), { pastorUid: 'eve' }));
  await assertFails(updateDoc(doc(as('pastorA'), 'churches/A'), { name: 'Renamed' }));
  await assertFails(updateDoc(doc(as('teacherA'), 'churches/A'), { about: 'x' }));
  await assertSucceeds(updateDoc(doc(as('pastorA'), 'churches/A'), { about: 'Welcome', city: 'Cairo', joinPolicy: 'open' }));
});

test('a suspended church is hidden from the public; private administration is for its pastor and the owner', async () => {
  await assertSucceeds(getDoc(doc(as(null), 'churches/A')));
  await assertFails(getDoc(doc(as(null), 'churches/S')));
  await assertSucceeds(getDoc(doc(as('pastorA'), 'churchPrivate/A')));
  await assertSucceeds(getDoc(doc(asOwner(), 'churchPrivate/A')));
  await assertFails(getDoc(doc(as('teacherA'), 'churchPrivate/A')));
  await assertFails(getDoc(doc(as('pastorB'), 'churchPrivate/A')));
});

// --- invitations: backend only ---
test('invitations cannot be created, reused or redeemed from the app; only the inviter and the owner list them', async () => {
  await assertSucceeds(getDoc(doc(as('pastorA'), 'invitations/i1')));
  await assertFails(getDoc(doc(as('pastorA'), 'invitations/i2')));
  await assertFails(getDoc(doc(as('eve'), 'invitations/i1')));
  await assertSucceeds(getDoc(doc(asOwner(), 'invitations/i2')));
  await assertFails(setDoc(doc(as('pastorA'), 'invitations/i3'), { email: 'a@b.c', kind: 'pastor', invitedBy: 'pastorA' }));
  await assertFails(updateDoc(doc(as('eve'), 'invitations/i1'), { status: 'used' }));
  await assertFails(updateDoc(doc(as('pastorA'), 'invitations/i1'), { status: 'revoked' }));
});

// --- posts: no mixing of churches, visibility respected ---
test('post visibility: public, members, teachers, hidden, removed, suspended church', async () => {
  await assertSucceeds(getDoc(doc(as(null), 'posts/pub')));
  await assertFails(getDoc(doc(as(null), 'posts/mem')));
  await assertFails(getDoc(doc(as('pastorB'), 'posts/mem')));
  await assertFails(getDoc(doc(as('pendingA'), 'posts/mem')));
  await assertFails(getDoc(doc(as('bannedA'), 'posts/mem')));
  await assertSucceeds(getDoc(doc(as('memberA'), 'posts/mem')));
  await assertFails(getDoc(doc(as('memberA'), 'posts/tch')));
  await assertSucceeds(getDoc(doc(as('teacherA'), 'posts/tch')));
  await assertFails(getDoc(doc(as('memberA'), 'posts/hid')));
  await assertSucceeds(getDoc(doc(as('pastorA'), 'posts/hid')));
  await assertFails(getDoc(doc(as(null), 'posts/gone')));
  await assertFails(getDoc(doc(as(null), 'posts/sus')));
});

test('feeds: the church feed and Discover work as queries; asking for more than you may see is refused', async () => {
  const feed = (db, levels) => getDocs(query(collection(db, 'posts'), where('churchId', '==', 'A'), where('churchOk', '==', true),
    where('status', '==', 'visible'), where('visibility', 'in', levels), orderBy('createdAt', 'desc')));
  await assertSucceeds(feed(as('memberA'), ['public', 'members']));
  await assertSucceeds(feed(as('teacherA'), ['public', 'members', 'teachers']));
  await assertFails(feed(as('memberA'), ['public', 'members', 'teachers']));
  await assertFails(feed(as('pastorB'), ['public', 'members']));
  await assertSucceeds(feed(as(null), ['public']));
  const discover = await assertSucceeds(getDocs(query(collection(as(null), 'posts'), where('churchOk', '==', true), where('status', '==', 'visible'),
    where('visibility', '==', 'public'), orderBy('createdAt', 'desc'))));
  if (discover.docs.some((d) => d.get('churchId') === 'S')) throw new Error('a suspended church leaked into Discover');
  await assertFails(getDocs(query(collection(as(null), 'posts'), where('visibility', '==', 'public'))));
});

test('only an active pastor or teacher posts, as themselves, into their own church', async () => {
  await assertSucceeds(setDoc(doc(as('teacherA'), 'posts/n1'), newPost('teacherA')));
  await assertFails(setDoc(doc(as('memberA'), 'posts/n2'), newPost('memberA')));
  await assertFails(setDoc(doc(as('teacherA'), 'posts/n3'), newPost('pastorA')));
  await assertFails(setDoc(doc(as('pastorB'), 'posts/n4'), newPost('pastorB')));
  await assertFails(setDoc(doc(as('teacherA'), 'posts/n5'), { ...newPost('teacherA'), reactionCount: 1000 }));
  await assertFails(setDoc(doc(as('teacherA'), 'posts/n6'), { ...newPost('teacherA'), status: 'hidden' }));
  await assertFails(setDoc(doc(as('teacherA'), 'posts/n7'), { ...newPost('teacherA'), churchOk: false }));
  // pastors and teachers both announce (the backend sends it to this church's people only)
  await assertSucceeds(setDoc(doc(as('teacherA'), 'posts/n8'), { ...newPost('teacherA'), kind: 'announcement' }));
  await assertSucceeds(setDoc(doc(as('pastorA'), 'posts/n9'), { ...newPost('pastorA'), kind: 'announcement' }));
  await assertFails(setDoc(doc(as('teacherA'), 'posts/n10'), { ...newPost('teacherA'), createdAt: Timestamp.fromMillis(0) }));
  await assertFails(updateDoc(doc(as('teacherA'), 'posts/mem'), { churchId: 'B' }));
  await assertFails(updateDoc(doc(as('teacherA'), 'posts/mem'), { status: 'hidden' }));
  await assertFails(updateDoc(doc(as('teacherA'), 'posts/mem'), { reactionCount: 99 }));
  await assertSucceeds(updateDoc(doc(as('pastorA'), 'posts/mem'), { status: 'hidden' }));
  await assertFails(updateDoc(doc(as('pastorA'), 'posts/gone'), { status: 'visible' })); // removed by moderation
  await assertFails(deleteDoc(doc(as('memberA'), 'posts/mem')));
  await assertSucceeds(deleteDoc(doc(as('teacherA'), 'posts/tch')));
  await assertSucceeds(deleteDoc(doc(as('pastorA'), 'posts/pub')));
});

test('a video link must be a YouTube id, and a story must expire within a day', async () => {
  await assertSucceeds(setDoc(doc(as('teacherA'), 'posts/v1'), { ...newPost('teacherA', { kind: 'video' }), video: { youtubeId: 'dQw4w9WgXcQ', title: 'x' } }));
  await assertFails(setDoc(doc(as('teacherA'), 'posts/v2'), { ...newPost('teacherA', { kind: 'video' }), video: { youtubeId: 'https://evil.example/x' } }));
  const inHours = (h) => Timestamp.fromMillis(Date.now() + h * 3_600_000);
  await assertSucceeds(setDoc(doc(as('teacherA'), 'posts/s1'), newPost('teacherA', { kind: 'story', expiresAt: inHours(24) })));
  await assertFails(setDoc(doc(as('teacherA'), 'posts/s2'), newPost('teacherA', { kind: 'story', expiresAt: inHours(24 * 30) })));
  await assertFails(setDoc(doc(as('teacherA'), 'posts/s3'), newPost('teacherA', { kind: 'story' })));
});

test('photos go public only through the pastor', async () => {
  const p = (author, visibility) => newPost(author, { visibility, attachments: [{ name: 'a', status: 'pending' }] });
  await assertFails(setDoc(doc(as('teacherA'), 'posts/ph1'), p('teacherA', 'public')));
  await assertSucceeds(setDoc(doc(as('teacherA'), 'posts/ph2'), p('teacherA', 'members')));
  await assertFails(updateDoc(doc(as('teacherA'), 'posts/ph2'), { visibility: 'public' }));
  await assertSucceeds(setDoc(doc(as('pastorA'), 'posts/ph3'), p('pastorA', 'public')));
  await assertSucceeds(setDoc(doc(as('teacherA'), 'posts/tx1'), newPost('teacherA', { visibility: 'public' })));
});

// --- comments and reactions ---
test('comments are written only by the backend; authors delete their own; only the pastor hides', async () => {
  await assertFails(setDoc(doc(as('memberA'), 'posts/mem/comments/c1'), { authorId: 'memberA', text: 'x', status: 'visible' }));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'posts/mem/comments/k'), { authorId: 'memberA', text: 'x', status: 'visible' }));
  await assertSucceeds(getDoc(doc(as('memberA'), 'posts/mem/comments/k')));
  await assertFails(getDoc(doc(as('pastorB'), 'posts/mem/comments/k')));
  await assertFails(updateDoc(doc(as('memberA'), 'posts/mem/comments/k'), { text: 'edited by someone' }));
  await assertFails(updateDoc(doc(as('teacherA'), 'posts/mem/comments/k'), { status: 'hidden' }));
  await assertFails(deleteDoc(doc(as('teacherA'), 'posts/mem/comments/k')));
  await assertSucceeds(updateDoc(doc(as('pastorA'), 'posts/mem/comments/k'), { status: 'hidden' }));
  await assertSucceeds(deleteDoc(doc(as('memberA'), 'posts/mem/comments/k')));
});

test('one reaction per person, nobody reacts for someone else, and banned members lose access at once', async () => {
  await assertSucceeds(setDoc(doc(as('memberA'), 'posts/mem/reactions/memberA'), { kind: 'amen' }));
  await assertFails(setDoc(doc(as('memberA'), 'posts/mem/reactions/teacherA'), { kind: 'amen' }));
  await assertFails(setDoc(doc(as('memberA'), 'posts/mem/reactions/memberA'), { kind: 'amen', weight: 50 }));
  await assertFails(setDoc(doc(as('bannedA'), 'posts/mem/reactions/bannedA'), { kind: 'amen' }));
  await assertFails(setDoc(doc(as('pastorB'), 'posts/pub/reactions/pastorB'), { kind: 'amen' }));
});

test('saved posts and notifications are private to their owner', async () => {
  await assertSucceeds(setDoc(doc(as('memberA'), 'users/memberA/saved/mem'), { postId: 'mem', churchId: 'A', savedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(as('memberA'), 'users/teacherA/saved/mem'), { postId: 'mem', churchId: 'A' }));
  await assertSucceeds(getDoc(doc(as('memberA'), 'users/memberA/notifications/n1')));
  await assertFails(getDoc(doc(as('teacherA'), 'users/memberA/notifications/n1')));
  await assertSucceeds(updateDoc(doc(as('memberA'), 'users/memberA/notifications/n1'), { read: true }));
  await assertFails(updateDoc(doc(as('memberA'), 'users/memberA/notifications/n1'), { kind: 'invitation' }));
  await assertFails(setDoc(doc(as('memberA'), 'users/memberA/notifications/n2'), { kind: 'invitation' }));
});

test('phones for push notifications: each person writes only their own, with a real token and nothing else', async () => {
  const phone = (extra = {}) => ({ token: 'ExponentPushToken[abc123]', type: 'expo', platform: 'ios', lang: 'ar', updatedAt: serverTimestamp(), ...extra });
  await assertSucceeds(setDoc(doc(as('memberA'), 'users/memberA/devices/p1'), phone()));
  await assertSucceeds(setDoc(doc(as('memberA'), 'users/memberA/devices/p2'), phone({ token: 'fcm-token:APA91b', type: 'fcm', platform: 'android', lang: 'en' })));
  await assertSucceeds(getDoc(doc(as('memberA'), 'users/memberA/devices/p1')));
  await assertFails(getDoc(doc(as('teacherA'), 'users/memberA/devices/p1')));
  await assertFails(setDoc(doc(as('teacherA'), 'users/memberA/devices/p3'), phone()));
  await assertFails(setDoc(doc(as(null), 'users/memberA/devices/p3'), phone()));
  await assertFails(setDoc(doc(as('memberA'), 'users/memberA/devices/p3'), phone({ token: 'https://evil.example/hook' })));
  await assertFails(setDoc(doc(as('memberA'), 'users/memberA/devices/p3'), phone({ type: 'webhook' })));
  await assertFails(setDoc(doc(as('memberA'), 'users/memberA/devices/p3'), phone({ platform: 'web' })));
  await assertFails(setDoc(doc(as('memberA'), 'users/memberA/devices/p3'), phone({ email: 'a@b.c' })));
  await assertFails(setDoc(doc(as('memberA'), 'users/memberA/devices/p3'), phone({ updatedAt: Timestamp.fromMillis(0) })));
  await assertFails(deleteDoc(doc(as('teacherA'), 'users/memberA/devices/p1')));
  await assertSucceeds(deleteDoc(doc(as('memberA'), 'users/memberA/devices/p1')));
});

test('videos of suspended churches are hidden; nobody writes videos from the app', async () => {
  await assertSucceeds(getDoc(doc(as(null), 'videos/v1')));
  await assertFails(getDoc(doc(as(null), 'videos/v2')));
  await assertFails(setDoc(doc(as('pastorA'), 'videos/v3'), { churchId: 'A', churchOk: true, liveStatus: 'live' }));
});

test('synced reader data belongs to its owner alone', async () => {
  const d = { json: '{}', updatedAt: 'now' };
  await assertSucceeds(setDoc(doc(as('eve'), 'userData/eve'), d));
  await assertSucceeds(getDoc(doc(as('eve'), 'userData/eve')));
  await assertFails(getDoc(doc(as('bob'), 'userData/eve')));
  await assertFails(setDoc(doc(as('bob'), 'userData/eve'), d));
  await assertFails(getDoc(doc(asOwner(), 'userData/eve')));
  await assertFails(setDoc(doc(as('eve'), 'userData/eve'), { ...d, owner: true }));
  await assertSucceeds(deleteDoc(doc(as('eve'), 'userData/eve')));
});

// --- reports and logs ---
test('anyone signed in can report; the owner and the church\'s own pastor read reports; logs are backend only', async () => {
  const r = { reporterId: 'memberA', target: 'posts/mem', category: 'abuse' };
  await assertSucceeds(setDoc(doc(as('memberA'), 'reports/r1'), r));
  await assertFails(setDoc(doc(as('memberA'), 'reports/r2'), { ...r, reporterId: 'pastorA' }));
  await assertFails(setDoc(doc(as('memberA'), 'reports/r3'), { ...r, churchId: 'B' }));
  await assertFails(setDoc(doc(as('memberA'), 'reports/r4'), { ...r, target: '../../users/x' }));
  await assertFails(setDoc(doc(as(null), 'reports/r5'), r));
  await assertSucceeds(getDoc(doc(as('pastorA'), 'reports/r0')));
  await assertFails(getDoc(doc(as('pastorB'), 'reports/r0')));
  await assertFails(getDoc(doc(as('teacherA'), 'reports/r0')));
  await assertSucceeds(getDoc(doc(asOwner(), 'reports/r0')));
  await assertFails(getDoc(doc(as('pastorA'), 'auditEvents/e0')));
  await assertSucceeds(getDoc(doc(asOwner(), 'auditEvents/e0')));
  await assertFails(setDoc(doc(as('pastorA'), 'auditEvents/e1'), { what: 'x' }));
  await assertFails(setDoc(doc(as('pastorA'), 'moderationActions/m1'), { what: 'x' }));
  await assertFails(setDoc(doc(asOwner(), 'config/platform'), { aiEnabled: false })); // through setPlatformConfig only
  await assertSucceeds(getDoc(doc(as(null), 'config/platform')));
  await assertFails(getDoc(doc(as('pastorA'), 'config/owners')));
  await assertFails(getDoc(doc(asOwner(), 'private/globalAI')));
  await assertFails(getDoc(doc(as('pastorA'), 'private/globalAI')));
  await assertFails(setDoc(doc(asOwner(), 'private/globalAI'), { provider: 'openai', apiKey: 'not-from-client' }));
});

// --- Storage: photos ---
const img = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const st = (uid, claims) => (uid ? env.authenticatedContext(uid, claims) : env.unauthenticatedContext()).storage();

test('uploads: only a pastor or teacher, into their own folder, for their own post, images under 15 MB', async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'posts/up'), { churchId: 'A', authorId: 'teacherA', kind: 'post', visibility: 'members', text: '', status: 'visible', churchOk: true }));
  const up = (uid, p, type = 'image/jpeg', bytes = img) => uploadBytes(sref(st(uid), p), bytes, { contentType: type });
  await assertSucceeds(up('teacherA', 'uploads/A/teacherA/up/p1.jpg'));
  await assertFails(up('memberA', 'uploads/A/memberA/up/p1.jpg'));
  await assertFails(up('teacherA', 'uploads/A/pastorA/up/p1.jpg'));
  await assertFails(up('teacherA', 'uploads/B/teacherA/up/p1.jpg'));
  await assertFails(up('pastorA', 'uploads/A/pastorA/up/p1.jpg')); // not the post's author
  await assertFails(up('teacherA', 'uploads/A/teacherA/up/p1.html', 'text/html'));
  await assertFails(up('teacherA', 'uploads/A/teacherA/up/p2.jpg', 'text/html'));
  await assertFails(up('teacherA', 'uploads/A/teacherA/up/big.jpg', 'image/jpeg', new Uint8Array(16 * 1024 * 1024)));
  await assertFails(getBytes(sref(st('teacherA'), 'uploads/A/teacherA/up/p1.jpg')));
});

test('processed photos are readable exactly as their post is', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const id of ['mem', 'pub', 'tch', 'hid']) await uploadBytes(sref(ctx.storage(), `media/A/${id}/p.webp`), img, { contentType: 'image/webp' });
  });
  const read = (uid, id) => getBytes(sref(st(uid), `media/A/${id}/p.webp`));
  await assertSucceeds(read(null, 'pub'));
  await assertFails(read(null, 'mem'));
  await assertSucceeds(read('memberA', 'mem'));
  await assertFails(read('pastorB', 'mem'));
  await assertFails(read('memberA', 'tch'));
  await assertSucceeds(read('teacherA', 'tch'));
  await assertFails(read('memberA', 'hid'));
  await assertSucceeds(read('pastorA', 'hid'));
  await assertFails(getBytes(sref(st(null), 'media/B/pub/p.webp'))); // the path's church must be the post's church
  await assertFails(uploadBytes(sref(st('pastorA'), 'media/A/pub/x.webp'), img, { contentType: 'image/webp' }));
});

test('a church\'s logo is public and replaced only by its pastor', async () => {
  await assertSucceeds(uploadBytes(sref(st('pastorA'), 'churchAssets/A/logo.png'), img, { contentType: 'image/png' }));
  await assertFails(uploadBytes(sref(st('teacherA'), 'churchAssets/A/logo.png'), img, { contentType: 'image/png' }));
  await assertFails(uploadBytes(sref(st('pastorB'), 'churchAssets/A/logo.png'), img, { contentType: 'image/png' }));
  await assertSucceeds(getBytes(sref(st(null), 'churchAssets/A/logo.png')));
});

// --- classes and meetings ---
const newClass = (teacherId, extra = {}) => ({ churchId: 'A', churchName: 'St. Mark', teacherId, teacherName: 'T', title: 'Sunday school', description: '', schedule: 'Fridays 10', kind: 'class', status: 'active', churchOk: true, createdAt: serverTimestamp(), ...extra });
/** A class as an older app version wrote it: no kind, a joining choice instead. */
const olderClass = (teacherId, access = 'open') => { const { kind, ...d } = newClass(teacherId, { access }); return d; };
const enrol = (uid, classId, status) => setDoc(doc(as(uid), `classes/${classId}/enrollments/${uid}`), { uid, churchId: 'A', displayName: uid, status, createdAt: serverTimestamp() });
const lesson = (author, extra = {}) => ({ title: 'Lesson 1', body: 'Read John 1', youtubeId: null, authorId: author, authorName: 'T', createdAt: serverTimestamp(), ...extra });
/** Documents written as the backend writes them (rules off); a createdAt of serverTimestamp() becomes a real time. */
const seed = (rows) => env.withSecurityRulesDisabled(async (ctx) => {
  for (const [p, d] of Object.entries(rows)) await setDoc(doc(ctx.firestore(), p), { ...d, ...('createdAt' in d ? { createdAt: Timestamp.now() } : {}) });
});
const student = (uid, status = 'active') => ({ uid, churchId: 'A', displayName: uid, status, via: 'code', createdAt: true });

test('classes: only the pastor or a teacher opens a class or a meeting, as themselves, in their own church', async () => {
  await assertSucceeds(setDoc(doc(as('teacherA'), 'classes/k1'), newClass('teacherA')));
  await assertSucceeds(setDoc(doc(as('pastorA'), 'classes/k2'), newClass('pastorA', { kind: 'meeting', title: 'Youth meeting' })));
  await assertSucceeds(setDoc(doc(as('teacherA'), 'classes/k4'), newClass('teacherA', { kind: 'meeting', title: 'Servants\' meeting' })));
  await assertSucceeds(setDoc(doc(as('pastorA'), 'classes/k5'), newClass('pastorA')));
  await assertSucceeds(setDoc(doc(as('teacherA'), 'classes/k6'), olderClass('teacherA'))); // an older app version
  await assertFails(setDoc(doc(as('memberA'), 'classes/k3'), newClass('memberA')));
  await assertFails(setDoc(doc(as('memberA'), 'classes/k3'), newClass('memberA', { kind: 'meeting' })));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k3'), newClass('pastorA'))); // in someone else's name
  await assertFails(setDoc(doc(as('pastorB'), 'classes/k3'), newClass('pastorB'))); // another church
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k3'), newClass('teacherA', { memberCount: 99 })));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k3'), newClass('teacherA', { title: '' })));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k3'), newClass('teacherA', { kind: 'party' })));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k3'), newClass('teacherA', { access: 'anyone' })));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k3'), newClass('teacherA', { churchId: 'S' })));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k3'), newClass('teacherA', { code: '1234' }))); // never on the public page
  // The teacher or the pastor edits and closes it; nobody else, and nobody hands it to another teacher, sets counts,
  // or turns a class into a meeting (its lessons would open to the whole church) or back.
  await assertFails(updateDoc(doc(as('memberA'), 'classes/k1'), { status: 'archived' }));
  await assertFails(updateDoc(doc(as('teacherA'), 'classes/k1'), { teacherId: 'memberA' }));
  await assertFails(updateDoc(doc(as('teacherA'), 'classes/k1'), { memberCount: 5 }));
  await assertFails(updateDoc(doc(as('teacherA'), 'classes/k1'), { kind: 'meeting' }));
  await assertFails(updateDoc(doc(as('pastorA'), 'classes/k2'), { kind: 'class' }));
  await assertFails(updateDoc(doc(as('teacherA'), 'classes/k6'), { kind: 'meeting' }));
  await assertSucceeds(updateDoc(doc(as('teacherA'), 'classes/k1'), { schedule: 'Saturdays 5 pm' }));
  await assertSucceeds(updateDoc(doc(as('pastorA'), 'classes/k1'), { title: 'Sunday school – juniors' }));
  await assertSucceeds(updateDoc(doc(as('pastorA'), 'classes/k4'), { status: 'archived' })); // the pastor manages every one
  await assertFails(updateDoc(doc(as('teacherA'), 'classes/k5'), { title: 'mine now' })); // another leader's class
  await assertFails(deleteDoc(doc(as('memberA'), 'classes/k2')));
  await assertFails(deleteDoc(doc(as('teacherA'), 'classes/k2'))); // a teacher deletes only their own
  await assertSucceeds(deleteDoc(doc(as('teacherA'), 'classes/k4')));
  await assertSucceeds(deleteDoc(doc(as('pastorA'), 'classes/k2')));
});

test('classes: nobody joins from the app (the backend checks the code); a code is for its class\'s teacher and the pastor only', async () => {
  await seed({
    'memberships/A_teacher2': { churchId: 'A', uid: 'teacher2', role: 'teacher', status: 'active' },
    'classes/k1': newClass('teacherA'), 'classes/k2': newClass('teacher2'), 'classes/old': olderClass('teacherA', 'open'),
    'classes/km': newClass('pastorA', { kind: 'meeting' }),
    'classes/k1/secret/code': { code: '4829', length: 4, churchId: 'A' }, 'classes/k2/secret/code': { code: '123456', length: 6, churchId: 'A' },
    'classCodes/A_4829': { classId: 'k1', churchId: 'A' }, 'classCodes/A_123456': { classId: 'k2', churchId: 'A' },
  });
  // Joining is never a direct write, at once or as a request, in a class, an older open class or a meeting.
  for (const [k, status] of [['k1', 'active'], ['k1', 'pending'], ['old', 'active'], ['old', 'pending'], ['km', 'active']]) {
    await assertFails(enrol('memberA', k, status));
  }
  await assertFails(enrol('teacherA', 'k2', 'active'));
  // The code: the class's own teacher and the church's pastor read it; other teachers, members and outsiders never.
  await assertSucceeds(getDoc(doc(as('teacherA'), 'classes/k1/secret/code')));
  await assertSucceeds(getDoc(doc(as('pastorA'), 'classes/k1/secret/code')));
  await assertSucceeds(getDoc(doc(as('pastorA'), 'classes/k2/secret/code')));
  await assertFails(getDoc(doc(as('teacherA'), 'classes/k2/secret/code')));
  await assertFails(getDoc(doc(as('memberA'), 'classes/k1/secret/code')));
  await assertFails(getDoc(doc(as('pastorB'), 'classes/k1/secret/code')));
  await assertFails(getDoc(doc(as(null), 'classes/k1/secret/code')));
  await assertFails(getDocs(collection(as('memberA'), 'classes/k1/secret')));
  await assertFails(getDocs(collectionGroup(as('teacherA'), 'secret')));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k1/secret/code'), { code: '0000' })); // made by the backend
  await assertFails(updateDoc(doc(as('pastorA'), 'classes/k1/secret/code'), { code: '0000' }));
  // The lookup from code to class: nobody, not even the pastor.
  await assertFails(getDoc(doc(as('teacherA'), 'classCodes/A_4829')));
  await assertFails(getDoc(doc(as('pastorA'), 'classCodes/A_4829')));
  await assertFails(getDocs(query(collection(as('memberA'), 'classCodes'), where('churchId', '==', 'A'))));
  await assertFails(setDoc(doc(as('teacherA'), 'classCodes/A_0000'), { classId: 'k1', churchId: 'A' }));

  // Students, as the backend admits them: each person sees their own place; a teacher sees only their own students,
  // the pastor every class's.
  await seed({ 'classes/k1/enrollments/memberA': student('memberA'), 'classes/k2/enrollments/memberA': student('memberA'), 'classes/old/enrollments/memberA': student('memberA', 'pending') });
  await assertSucceeds(getDoc(doc(as('memberA'), 'classes/k1/enrollments/memberA')));
  await assertFails(getDoc(doc(as('eve'), 'classes/k1/enrollments/memberA')));
  await assertFails(getDocs(collection(as('memberA'), 'classes/k1/enrollments')));
  await assertSucceeds(getDocs(query(collection(as('teacherA'), 'classes/k1/enrollments'), where('status', '==', 'active'))));
  await assertFails(getDocs(collection(as('teacherA'), 'classes/k2/enrollments')));
  await assertFails(getDoc(doc(as('teacherA'), 'classes/k2/enrollments/memberA')));
  await assertSucceeds(getDocs(collection(as('teacher2'), 'classes/k2/enrollments')));
  await assertSucceeds(getDocs(collection(as('pastorA'), 'classes/k2/enrollments')));
  await assertFails(getDocs(collection(as('pastorB'), 'classes/k1/enrollments')));
  // The reader's own classes across the church (one collection-group query), and nobody else's.
  await assertSucceeds(getDocs(query(collectionGroup(as('memberA'), 'enrollments'), where('uid', '==', 'memberA'), where('churchId', '==', 'A'))));
  await assertFails(getDocs(query(collectionGroup(as('memberA'), 'enrollments'), where('churchId', '==', 'A'))));
  await assertFails(getDocs(query(collectionGroup(as('eve'), 'enrollments'), where('uid', '==', 'memberA'))));
  // An older class's request: its teacher admits it; nobody admits themselves; nothing else changes.
  await assertFails(updateDoc(doc(as('memberA'), 'classes/old/enrollments/memberA'), { status: 'active' }));
  await assertFails(updateDoc(doc(as('pastorB'), 'classes/old/enrollments/memberA'), { status: 'active' }));
  await assertSucceeds(updateDoc(doc(as('teacherA'), 'classes/old/enrollments/memberA'), { status: 'active' }));
  await assertFails(updateDoc(doc(as('teacherA'), 'classes/k1/enrollments/memberA'), { via: 'teacher' }));
  // Leaving, and removing someone (only from one's own class).
  await assertSucceeds(deleteDoc(doc(as('memberA'), 'classes/k2/enrollments/memberA')));
  await assertFails(deleteDoc(doc(as('eve'), 'classes/k1/enrollments/memberA')));
  await assertFails(deleteDoc(doc(as('teacher2'), 'classes/k1/enrollments/memberA')));
  await assertSucceeds(deleteDoc(doc(as('teacherA'), 'classes/k1/enrollments/memberA')));
});

test('classes: lessons are for the students admitted; a meeting\'s topics for every member of its church', async () => {
  await seed({
    'memberships/A_teacher2': { churchId: 'A', uid: 'teacher2', role: 'teacher', status: 'active' },
    'classes/k1': newClass('teacherA'), 'classes/km': newClass('pastorA', { kind: 'meeting', title: 'Youth meeting' }),
    'classes/ks': newClass('x', { churchId: 'S', churchOk: false }),
  });
  await assertSucceeds(setDoc(doc(as('teacherA'), 'classes/k1/lessons/l1'), lesson('teacherA')));
  await assertSucceeds(setDoc(doc(as('pastorA'), 'classes/k1/lessons/l2'), lesson('pastorA', { youtubeId: 'dQw4w9WgXcQ' })));
  await assertFails(setDoc(doc(as('memberA'), 'classes/k1/lessons/l3'), lesson('memberA')));
  await assertFails(setDoc(doc(as('teacher2'), 'classes/k1/lessons/l3'), lesson('teacher2'))); // another teacher's class
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k1/lessons/l3'), lesson('pastorA')));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k1/lessons/l3'), lesson('teacherA', { youtubeId: 'javascript:alert(1)' })));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k1/lessons/l3'), lesson('teacherA', { title: '' })));
  // Not yet a student: no lessons.
  await assertFails(getDoc(doc(as('memberA'), 'classes/k1/lessons/l1')));
  await assertFails(getDocs(collection(as('memberA'), 'classes/k1/lessons')));
  await assertFails(getDocs(collection(as('teacher2'), 'classes/k1/lessons')));
  await seed({ 'classes/k1/enrollments/memberA': student('memberA') });
  await assertSucceeds(getDoc(doc(as('memberA'), 'classes/k1/lessons/l1')));
  await assertSucceeds(getDocs(collection(as('memberA'), 'classes/k1/lessons')));
  await assertFails(getDoc(doc(as('eve'), 'classes/k1/lessons/l1')));
  await assertFails(getDoc(doc(as(null), 'classes/k1/lessons/l1')));
  await assertFails(getDoc(doc(as('pastorB'), 'classes/k1/lessons/l1')));
  await assertSucceeds(getDoc(doc(as('pastorA'), 'classes/k1/lessons/l1')));
  await assertSucceeds(getDoc(doc(asOwner(), 'classes/k1/lessons/l1')));
  await assertFails(updateDoc(doc(as('memberA'), 'classes/k1/lessons/l1'), { title: 'mine' }));
  await assertFails(deleteDoc(doc(as('memberA'), 'classes/k1/lessons/l1')));

  // A meeting: its leader writes its topics; every active member of the church reads them with no join step.
  await assertSucceeds(setDoc(doc(as('pastorA'), 'classes/km/lessons/t1'), lesson('pastorA', { title: 'Topic 1' })));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/km/lessons/t2'), lesson('teacherA'))); // not its leader
  await assertFails(setDoc(doc(as('memberA'), 'classes/km/lessons/t2'), lesson('memberA')));
  await assertSucceeds(getDoc(doc(as('memberA'), 'classes/km/lessons/t1')));
  await assertSucceeds(getDocs(collection(as('memberA'), 'classes/km/lessons')));
  await assertSucceeds(getDocs(collection(as('teacherA'), 'classes/km/lessons')));
  await assertFails(getDocs(collection(as('pendingA'), 'classes/km/lessons'))); // not yet a member of the church
  await assertFails(getDocs(collection(as('bannedA'), 'classes/km/lessons')));
  await assertFails(getDocs(collection(as('eve'), 'classes/km/lessons')));
  await assertFails(getDocs(collection(as(null), 'classes/km/lessons')));
  await assertFails(getDocs(collection(as('pastorB'), 'classes/km/lessons')));

  // The list is public for active classes and meetings of active churches; a closed one is for its leaders only.
  await assertSucceeds(getDocs(query(collection(as(null), 'classes'), where('churchId', '==', 'A'), where('churchOk', '==', true), where('status', '==', 'active'))));
  await assertFails(getDocs(query(collection(as(null), 'classes'), where('churchId', '==', 'A'))));
  await assertFails(getDoc(doc(as('memberA'), 'classes/ks'))); // suspended church
  await assertSucceeds(updateDoc(doc(as('teacherA'), 'classes/k1'), { status: 'archived' }));
  await assertSucceeds(updateDoc(doc(as('pastorA'), 'classes/km'), { status: 'archived' }));
  await assertFails(getDoc(doc(as('memberA'), 'classes/k1')));
  await assertFails(getDoc(doc(as('memberA'), 'classes/k1/lessons/l1')));
  await assertFails(getDocs(collection(as('memberA'), 'classes/km/lessons')));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k1/lessons/l4'), lesson('teacherA')));
  await assertSucceeds(getDoc(doc(as('pastorA'), 'classes/k1')));
  await assertSucceeds(getDocs(collection(as('pastorA'), 'classes/km/lessons')));
  await assertSucceeds(getDocs(query(collection(as('pastorA'), 'classes'), where('churchId', '==', 'A'))));
});

// --- the owner's emergency stop, suspended accounts and the announcement ---
test('the announcement is for everyone to read; the freeze and suspensions are backend only', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'config/announcement'), { en: 'Hello', ar: 'مرحبا' });
    await setDoc(doc(ctx.firestore(), 'suspended/eve'), { by: 'owner' });
  });
  await assertSucceeds(getDoc(doc(as(null), 'config/announcement')));
  await assertFails(setDoc(doc(asOwner(), 'config/announcement'), { en: 'Not through the rules' }));
  await assertFails(getDoc(doc(as('eve'), 'config/frozen')));
  await assertFails(getDoc(doc(as('eve'), 'suspended/eve')));
  await assertFails(deleteDoc(doc(as('eve'), 'suspended/eve')));
  await assertFails(setDoc(doc(as('memberA'), 'suspended/memberA'), { by: 'memberA' }));
});

test('while the network is frozen nobody posts, joins or reacts; reading still works', async () => {
  const stamp = { createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(as('teacherA'), 'posts/before'), { ...newPost('teacherA'), ...stamp }));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'config/frozen'), { by: 'owner' }));
  await assertFails(setDoc(doc(as('teacherA'), 'posts/during'), { ...newPost('teacherA'), ...stamp }));
  await assertFails(setDoc(doc(as('pastorB'), 'memberships/A_pastorB'), { churchId: 'A', uid: 'pastorB', role: 'member', status: 'pending', ...stamp }));
  await assertFails(setDoc(doc(as('memberA'), 'posts/mem/reactions/memberA'), { kind: 'amen', ...stamp }));
  await assertSucceeds(getDoc(doc(as('memberA'), 'posts/mem')));
  await assertSucceeds(getDoc(doc(as('memberA'), 'churches/A')));
  await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'config/frozen')));
  await assertSucceeds(setDoc(doc(as('teacherA'), 'posts/after'), { ...newPost('teacherA'), ...stamp }));
});

test('a suspended account writes nothing, even with a sign-in it still holds; others carry on', async () => {
  const stamp = { createdAt: serverTimestamp() };
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'suspended/teacherA'), { by: 'owner' }));
  await assertFails(setDoc(doc(as('teacherA'), 'posts/nope'), { ...newPost('teacherA'), ...stamp }));
  await assertFails(updateDoc(doc(as('teacherA'), 'posts/mem'), { text: 'changed' }));
  await assertFails(setDoc(doc(as('teacherA'), 'posts/mem/reactions/teacherA'), { kind: 'amen', ...stamp }));
  await assertSucceeds(setDoc(doc(as('memberA'), 'posts/mem/reactions/memberA'), { kind: 'amen', ...stamp }));
});

// --- the classroom (functions/src/classroom.js) ---
const challenge = (by, extra = {}) => ({ title: 'Quiz', mode: 'live', status: 'draft', questions: [{ q: 'Who?', options: ['a', 'b', 'c', 'd'] }], current: -1, seconds: 20, reveal: [], createdBy: by, createdAt: serverTimestamp(), ...extra });
test('classroom: the teacher writes challenges, cards and feed posts; students read them, react, comment, raise a hand; scores and progress are backend only', async () => {
  await seed({
    'memberships/A_teacher2': { churchId: 'A', uid: 'teacher2', role: 'teacher', status: 'active' },
    'memberships/A_member2': { churchId: 'A', uid: 'member2', role: 'member', status: 'active' },
    'classes/k1': newClass('teacherA'), 'classes/km': newClass('pastorA', { kind: 'meeting', title: 'Youth meeting' }),
    'classes/k1/enrollments/memberA': student('memberA'),
    'classes/k1/feed/f1': { kind: 'lesson', refId: 'l1', title: 'Lesson', text: '', by: 'teacherA', byName: 'T', reactionCount: 0, commentCount: 0, reactions: {}, createdAt: true },
    'classes/k1/challenges/c0': challenge('teacherA', { status: 'live', current: 0 }),
    'classes/k1/challenges/c0/secret/key': { answers: [1] },
    'classes/k1/challenges/c0/answers/memberA': { uid: 'memberA', score: 900 },
    'classes/k1/progress/memberA': { uid: 'memberA', points: 900, badges: ['first_answer'] },
    'classes/k1/chat/m1': { uid: 'teacherA', name: 'T', role: 'teacher', text: 'Welcome', createdAt: true },
  });
  // The study: its teacher and the pastor set it; a student never; only known kinds.
  await assertSucceeds(updateDoc(doc(as('teacherA'), 'classes/k1'), { study: { kind: 'bible', book: 'John', chapter: 3, from: 1, to: 21, title: 'John 3', setAt: 1, by: 'teacherA' } }));
  await assertSucceeds(updateDoc(doc(as('pastorA'), 'classes/k1'), { study: { kind: 'agpeya', hour: 'prime', title: 'Prime', setAt: 2, by: 'pastorA' } }));
  await assertFails(updateDoc(doc(as('memberA'), 'classes/k1'), { study: { kind: 'bible', book: 'John', chapter: 3, setAt: 3, by: 'memberA' } }));
  await assertFails(updateDoc(doc(as('teacherA'), 'classes/k1'), { study: { kind: 'party', setAt: 4, by: 'teacherA' } }));
  await assertFails(updateDoc(doc(as('teacherA'), 'classes/k1'), { study: { kind: 'bible', secret: 'x', setAt: 4, by: 'teacherA' } }));
  // Challenges: the teacher writes them without answers; the key is the leaders'; students read the challenge but
  // never the key, and never write answers or progress.
  await assertSucceeds(setDoc(doc(as('teacherA'), 'classes/k1/challenges/c1'), challenge('teacherA')));
  await assertSucceeds(setDoc(doc(as('teacherA'), 'classes/k1/challenges/c1/secret/key'), { answers: [1] }));
  await assertFails(setDoc(doc(as('memberA'), 'classes/k1/challenges/c2'), challenge('memberA')));
  await assertFails(setDoc(doc(as('teacher2'), 'classes/k1/challenges/c2'), challenge('teacher2')));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k1/challenges/c2'), challenge('teacherA', { mode: 'party' })));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k1/challenges/c2'), challenge('teacherA', { seconds: 2 })));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k1/challenges/c2'), challenge('teacherA', { winners: [] })));
  await assertSucceeds(updateDoc(doc(as('teacherA'), 'classes/k1/challenges/c1'), { status: 'live', current: 0, questionAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(as('teacherA'), 'classes/k1/challenges/c1'), { status: 'ended' })); // the backend ends it
  await assertFails(updateDoc(doc(as('memberA'), 'classes/k1/challenges/c1'), { current: 1 }));
  await assertSucceeds(getDoc(doc(as('memberA'), 'classes/k1/challenges/c0')));
  await assertSucceeds(getDoc(doc(as('pastorA'), 'classes/k1/challenges/c0')));
  await assertFails(getDoc(doc(as('member2'), 'classes/k1/challenges/c0'))); // not in the class
  await assertFails(getDoc(doc(as('memberA'), 'classes/k1/challenges/c0/secret/key')));
  await assertSucceeds(getDoc(doc(as('teacherA'), 'classes/k1/challenges/c0/secret/key')));
  await assertSucceeds(getDoc(doc(as('memberA'), 'classes/k1/challenges/c0/answers/memberA')));
  await assertFails(setDoc(doc(as('memberA'), 'classes/k1/challenges/c0/answers/memberA'), { uid: 'memberA', score: 99999 }));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k1/challenges/c0/answers/memberA'), { uid: 'memberA', score: 0 }));
  await assertSucceeds(getDocs(query(collection(as('memberA'), 'classes/k1/challenges/c0/answers'), orderBy('score', 'desc'))));
  await assertSucceeds(getDoc(doc(as('memberA'), 'classes/k1/progress/memberA')));
  await assertFails(updateDoc(doc(as('memberA'), 'classes/k1/progress/memberA'), { points: 1000000 }));
  await assertFails(updateDoc(doc(as('teacherA'), 'classes/k1/progress/memberA'), { badges: ['winner'] }));
  // Cards: the teacher's deck.
  const card = { kind: 'verse', front: 'John 3:16', back: 'For God so loved...', ref: 'John.3.16', createdBy: 'teacherA', createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(as('teacherA'), 'classes/k1/cards/v1'), card));
  await assertFails(setDoc(doc(as('memberA'), 'classes/k1/cards/v2'), { ...card, createdBy: 'memberA' }));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k1/cards/v2'), { ...card, kind: 'joke' }));
  await assertSucceeds(getDoc(doc(as('memberA'), 'classes/k1/cards/v1')));
  await assertFails(getDoc(doc(as('member2'), 'classes/k1/cards/v1')));
  // Hands: a student raises their own; the teacher answers it; nobody raises another's.
  const hand = { uid: 'memberA', name: 'M', kind: 'question', text: 'Why?', status: 'raised', raisedAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(as('memberA'), 'classes/k1/hands/memberA'), hand));
  await assertFails(setDoc(doc(as('memberA'), 'classes/k1/hands/member2'), { ...hand, uid: 'member2' }));
  await assertFails(setDoc(doc(as('member2'), 'classes/k1/hands/member2'), { ...hand, uid: 'member2' }));
  await assertFails(setDoc(doc(as('memberA'), 'classes/k1/hands/memberA'), { ...hand, status: 'done' }));
  await assertSucceeds(updateDoc(doc(as('teacherA'), 'classes/k1/hands/memberA'), { status: 'answering' }));
  await assertSucceeds(updateDoc(doc(as('teacherA'), 'classes/k1/hands/memberA'), { status: 'done', answer: 'Because...' }));
  await assertFails(updateDoc(doc(as('memberA'), 'classes/k1/hands/memberA'), { answer: 'I answer myself' }));
  await assertSucceeds(deleteDoc(doc(as('memberA'), 'classes/k1/hands/memberA')));
  // Chat: read by the class, written only by the backend; a writer or a leader deletes.
  await assertSucceeds(getDoc(doc(as('memberA'), 'classes/k1/chat/m1')));
  await assertFails(getDoc(doc(as('member2'), 'classes/k1/chat/m1')));
  await assertFails(setDoc(doc(as('memberA'), 'classes/k1/chat/m2'), { uid: 'memberA', name: 'M', role: 'student', text: 'hi', createdAt: serverTimestamp() }));
  await assertFails(deleteDoc(doc(as('memberA'), 'classes/k1/chat/m1')));
  await assertSucceeds(deleteDoc(doc(as('teacherA'), 'classes/k1/chat/m1')));
  // The feed: the teacher posts; students read, react once (their own document), comment; counts are the backend's.
  const post = { kind: 'post', title: '', text: 'Bring your Bibles', by: 'teacherA', byName: 'T', reactionCount: 0, commentCount: 0, reactions: {}, createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(as('teacherA'), 'classes/k1/feed/p1'), post));
  await assertFails(setDoc(doc(as('memberA'), 'classes/k1/feed/p2'), { ...post, by: 'memberA' }));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k1/feed/p2'), { ...post, kind: 'badge' }));
  await assertFails(setDoc(doc(as('teacherA'), 'classes/k1/feed/p2'), { ...post, reactionCount: 50 }));
  await assertFails(updateDoc(doc(as('teacherA'), 'classes/k1/feed/p1'), { reactionCount: 50 }));
  await assertSucceeds(getDocs(query(collection(as('memberA'), 'classes/k1/feed'), orderBy('createdAt', 'desc'))));
  await assertFails(getDocs(query(collection(as('member2'), 'classes/k1/feed'), orderBy('createdAt', 'desc'))));
  await assertSucceeds(setDoc(doc(as('memberA'), 'classes/k1/feed/f1/reactions/memberA'), { kind: 'love', name: 'M', createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(as('memberA'), 'classes/k1/feed/f1/reactions/member2'), { kind: 'love', createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(as('member2'), 'classes/k1/feed/f1/reactions/member2'), { kind: 'love', createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(as('memberA'), 'classes/k1/feed/f1/reactions/memberA'), { kind: 'angry', createdAt: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(as('memberA'), 'classes/k1/feed/f1/comments/x1'), { uid: 'memberA', name: 'M', text: 'Amen', createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(as('memberA'), 'classes/k1/feed/f1/comments/x2'), { uid: 'teacherA', name: 'M', text: 'Amen', createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(as('member2'), 'classes/k1/feed/f1/comments/x2'), { uid: 'member2', name: 'M', text: 'Amen', createdAt: serverTimestamp() }));
  await assertSucceeds(deleteDoc(doc(as('teacherA'), 'classes/k1/feed/f1/comments/x1')));
  // In a meeting every active member of the church takes part.
  await assertSucceeds(setDoc(doc(as('member2'), 'classes/km/hands/member2'), { ...hand, uid: 'member2' }));
  await assertSucceeds(setDoc(doc(as('pastorA'), 'classes/km/feed/p1'), { ...post, by: 'pastorA' }));
  await assertSucceeds(setDoc(doc(as('member2'), 'classes/km/feed/p1/reactions/member2'), { kind: 'amen', createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(as('pastorB'), 'classes/km/feed/p1/reactions/pastorB'), { kind: 'amen', createdAt: serverTimestamp() }));
});
