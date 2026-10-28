// Firestore rules (firestore.rules) in the emulator: run with `npm test` in firebase/.
// Most checks are refusals: the things Task1 §21 says users must never be able to do.
const { test, before, after, beforeEach } = require('node:test');
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, deleteDoc } = require('firebase/firestore');

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-askholybible',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8') },
  });
});
after(() => env.cleanup());

// Church A (active) with a pastor, a teacher, a member, a pending member and a banned member; church B (active,
// another pastor); church S (suspended). Posts in A at each visibility.
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    const put = (p, d) => setDoc(doc(db, p), d);
    await put('churches/A', { name: 'St. Mark', status: 'active', joinPolicy: 'approval', about: '' });
    await put('churches/B', { name: 'St. George', status: 'active', joinPolicy: 'approval', about: '' });
    await put('churches/S', { name: 'Suspended', status: 'suspended', joinPolicy: 'approval', about: '' });
    const m = (c, uid, role, status = 'active') => put(`memberships/${c}_${uid}`, { churchId: c, uid, role, status });
    await m('A', 'pastorA', 'pastor'); await m('A', 'teacherA', 'teacher'); await m('A', 'memberA', 'member');
    await m('A', 'pendingA', 'member', 'pending'); await m('A', 'bannedA', 'member', 'banned');
    await m('B', 'pastorB', 'pastor');
    const post = (id, visibility, status = 'visible') => put(`posts/${id}`, { churchId: 'A', authorId: 'teacherA', visibility, text: 'hi', status });
    await post('pub', 'public'); await post('mem', 'members'); await post('tch', 'teachers'); await post('hid', 'members', 'hidden');
    await put('invitations/i1', { email: 'x@y.z', kind: 'pastor' });
  });
});

const as = uid => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
const asOwner = () => env.authenticatedContext('owner', { owner: true }).firestore();

// --- roles: nobody promotes themselves ---
test('a user cannot make themselves pastor or teacher, or approve their own membership', async () => {
  await assertFails(setDoc(doc(as('eve'), 'memberships/A_eve'), { churchId: 'A', uid: 'eve', role: 'pastor', status: 'active' }));
  await assertFails(setDoc(doc(as('eve'), 'memberships/A_eve'), { churchId: 'A', uid: 'eve', role: 'teacher', status: 'pending' }));
  await assertFails(setDoc(doc(as('eve'), 'memberships/A_eve'), { churchId: 'A', uid: 'eve', role: 'member', status: 'active' }));
  await assertFails(updateDoc(doc(as('pendingA'), 'memberships/A_pendingA'), { status: 'active' }));
  await assertFails(updateDoc(doc(as('memberA'), 'memberships/A_memberA'), { role: 'pastor' }));
  await assertFails(updateDoc(doc(as('teacherA'), 'memberships/A_memberA'), { role: 'teacher' }));
});

test('a join request is allowed only as a pending member, for yourself, of an active church', async () => {
  await assertSucceeds(setDoc(doc(as('eve'), 'memberships/A_eve'), { churchId: 'A', uid: 'eve', role: 'member', status: 'pending' }));
  await assertFails(setDoc(doc(as('eve'), 'memberships/A_bob'), { churchId: 'A', uid: 'bob', role: 'member', status: 'pending' }));
  await assertFails(setDoc(doc(as('eve'), 'memberships/S_eve'), { churchId: 'S', uid: 'eve', role: 'member', status: 'pending' }));
});

test('a user profile cannot carry role fields', async () => {
  await assertFails(setDoc(doc(as('eve'), 'users/eve'), { displayName: 'Eve', owner: true }));
  await assertSucceeds(setDoc(doc(as('eve'), 'users/eve'), { displayName: 'Eve' }));
  await assertFails(updateDoc(doc(as('eve'), 'users/eve'), { role: 'pastor' }));
  await assertFails(setDoc(doc(as('eve'), 'users/bob'), { displayName: 'Bob' }));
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

// --- churches ---
test('nobody creates an official church from the app, and a pastor cannot change another church', async () => {
  await assertFails(setDoc(doc(as('eve'), 'churches/X'), { name: 'Fake', status: 'active' }));
  await assertFails(setDoc(doc(as('pastorA'), 'churches/X'), { name: 'Mine', status: 'active' }));
  await assertFails(updateDoc(doc(as('pastorB'), 'churches/A'), { about: 'taken over' }));
  await assertFails(updateDoc(doc(as('pastorA'), 'churches/A'), { status: 'active', verifiedUntil: 99 }));
  await assertFails(updateDoc(doc(as('teacherA'), 'churches/A'), { about: 'x' }));
  await assertSucceeds(updateDoc(doc(as('pastorA'), 'churches/A'), { about: 'Welcome' }));
});

test('a suspended church is hidden from the public', async () => {
  await assertSucceeds(getDoc(doc(as(null), 'churches/A')));
  await assertFails(getDoc(doc(as(null), 'churches/S')));
});

// --- invitations: backend only ---
test('invitations cannot be read, created, reused or redeemed from the app', async () => {
  await assertFails(getDoc(doc(as('pastorA'), 'invitations/i1')));
  await assertFails(setDoc(doc(as('pastorA'), 'invitations/i2'), { email: 'a@b.c', kind: 'pastor' }));
  await assertFails(updateDoc(doc(as('eve'), 'invitations/i1'), { usedAt: 1 }));
  await assertFails(getDoc(doc(asOwner(), 'invitations/i1')));
});

// --- posts: no mixing of churches, visibility respected ---
test('post visibility: public, members, teachers, hidden', async () => {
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
});

test('only an active pastor or teacher posts, as themselves, into their own church', async () => {
  const p = (author, church = 'A') => ({ churchId: church, authorId: author, visibility: 'members', text: 'x', status: 'visible' });
  await assertSucceeds(setDoc(doc(as('teacherA'), 'posts/n1'), p('teacherA')));
  await assertFails(setDoc(doc(as('memberA'), 'posts/n2'), p('memberA')));
  await assertFails(setDoc(doc(as('teacherA'), 'posts/n3'), p('pastorA')));
  await assertFails(setDoc(doc(as('pastorB'), 'posts/n4'), p('pastorB', 'A')));
  await assertFails(setDoc(doc(as('teacherA'), 'posts/n5'), { ...p('teacherA'), likeCount: 1000 }));
  await assertFails(updateDoc(doc(as('teacherA'), 'posts/mem'), { churchId: 'B' }));
  await assertFails(updateDoc(doc(as('teacherA'), 'posts/mem'), { status: 'hidden' }));
  await assertSucceeds(updateDoc(doc(as('pastorA'), 'posts/mem'), { status: 'hidden' }));
  await assertFails(deleteDoc(doc(as('teacherA'), 'posts/mem')));
});

test('a banned member loses access at once, whatever their sign-in token says', async () => {
  await assertFails(setDoc(doc(as('bannedA'), 'posts/mem/comments/c1'), { authorId: 'bannedA', text: 'x', status: 'visible' }));
  await assertSucceeds(setDoc(doc(as('memberA'), 'posts/mem/comments/c2'), { authorId: 'memberA', text: 'x', status: 'visible' }));
});

// --- comments and reactions ---
test('comments: members of that church only, as themselves; outsiders cannot comment on public posts', async () => {
  await assertFails(setDoc(doc(as('pastorB'), 'posts/pub/comments/c1'), { authorId: 'pastorB', text: 'x', status: 'visible' }));
  await assertFails(setDoc(doc(as('memberA'), 'posts/mem/comments/c3'), { authorId: 'teacherA', text: 'x', status: 'visible' }));
  await assertFails(setDoc(doc(as('memberA'), 'posts/tch/comments/c4'), { authorId: 'memberA', text: 'x', status: 'visible' }));
});

test('one reaction per person, and nobody reacts for someone else', async () => {
  await assertSucceeds(setDoc(doc(as('memberA'), 'posts/mem/reactions/memberA'), { kind: 'amen' }));
  await assertFails(setDoc(doc(as('memberA'), 'posts/mem/reactions/teacherA'), { kind: 'amen' }));
  await assertFails(setDoc(doc(as('memberA'), 'posts/mem/reactions/memberA'), { kind: 'amen', weight: 50 }));
});

// --- decisions from the Task1 deliberation (DECISIONS-Task1.md) ---
test('photos go public only through the pastor', async () => {
  const p = (author, visibility) => ({ churchId: 'A', authorId: author, visibility, text: 'x', status: 'visible', attachments: ['a.jpg'] });
  await assertFails(setDoc(doc(as('teacherA'), 'posts/ph1'), p('teacherA', 'public')));
  await assertSucceeds(setDoc(doc(as('teacherA'), 'posts/ph2'), p('teacherA', 'members')));
  await assertFails(updateDoc(doc(as('teacherA'), 'posts/ph2'), { visibility: 'public' }));
  await assertSucceeds(setDoc(doc(as('pastorA'), 'posts/ph3'), p('pastorA', 'public')));
  await assertSucceeds(setDoc(doc(as('teacherA'), 'posts/tx1'), { churchId: 'A', authorId: 'teacherA', visibility: 'public', text: 'x', status: 'visible' }));
});

test('only the pastor hides a comment; teachers cannot', async () => {
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'posts/mem/comments/k'), { authorId: 'memberA', text: 'x', status: 'visible' }));
  await assertFails(updateDoc(doc(as('teacherA'), 'posts/mem/comments/k'), { status: 'hidden' }));
  await assertSucceeds(updateDoc(doc(as('pastorA'), 'posts/mem/comments/k'), { status: 'hidden' }));
});

test('the YouTube channel and verification are not pastor-editable', async () => {
  await assertFails(updateDoc(doc(as('pastorA'), 'churches/A'), { youtubeChannelId: 'UCfake' }));
  await assertFails(updateDoc(doc(as('pastorA'), 'churches/A'), { verifiedUntil: 99 }));
});

// --- reports and logs ---
test('anyone signed in can report; only the owner reads reports; logs are backend only', async () => {
  const r = { reporterId: 'memberA', target: 'posts/mem', category: 'abuse' };
  await assertSucceeds(setDoc(doc(as('memberA'), 'reports/r1'), r));
  await assertFails(setDoc(doc(as('memberA'), 'reports/r2'), { ...r, reporterId: 'pastorA' }));
  await assertFails(setDoc(doc(as(null), 'reports/r3'), r));
  await assertFails(getDoc(doc(as('pastorA'), 'reports/r1')));
  await assertSucceeds(getDoc(doc(asOwner(), 'reports/r1')));
  await assertFails(setDoc(doc(as('pastorA'), 'auditEvents/e1'), { what: 'x' }));
  await assertFails(setDoc(doc(as('pastorA'), 'moderationActions/m1'), { what: 'x' }));
});
