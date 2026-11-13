// The trusted backend (functions/src) end to end in the emulators: real sign-ins, real callable requests, real
// triggers. Run with `npm run test:functions` in firebase/. Task1 §21 and §31 list what is checked here.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || 'demo-askholybible';
// The functions' own packages (firebase-admin, sharp), loaded as the functions load them.
const fnRequire = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'));
const { initializeApp } = fnRequire('firebase-admin/app');
const { getFirestore, Timestamp } = fnRequire('firebase-admin/firestore');
const { getAuth } = fnRequire('firebase-admin/auth');
const { getStorage } = fnRequire('firebase-admin/storage');
const sharp = fnRequire('sharp');

const PROJECT = 'demo-askholybible';
const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9195';
const FUNCS = 'http://127.0.0.1:5095';
const app = initializeApp({ projectId: PROJECT, storageBucket: `${PROJECT}.appspot.com` }, 'test');
const db = getFirestore(app);
const auth = getAuth(app);
const bucket = getStorage(app).bucket();

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(check, what, ms = 20000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await check();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await wait(250);
  }
}

// ---------- people ----------
async function idp(op, body) {
  const r = await fetch(`http://${AUTH}/identitytoolkit.googleapis.com/v1/accounts:${op}?key=test`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, returnSecureToken: true }) });
  const j = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(j));
  return j;
}
/** A signed-in person: { uid, email, token, call(name, data) }. verified: whether the email is confirmed. */
async function person(name, { verified = true } = {}) {
  const email = `${name}.${Math.random().toString(36).slice(2, 8)}@example.com`;
  const s = await idp('signUp', { email, password: 'secret123' });
  await auth.updateUser(s.localId, { displayName: name, emailVerified: verified });
  const p = { uid: s.localId, email, name };
  p.refresh = async () => { p.token = (await idp('signInWithPassword', { email, password: 'secret123' })).idToken; };
  await p.refresh();
  p.call = (fn, data = {}) => call(fn, data, p.token);
  return p;
}
async function call(fn, data, token) {
  const r = await fetch(`${FUNCS}/${PROJECT}/us-central1/${fn}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ data }),
  });
  const j = await r.json().catch(() => ({}));
  if (j.error) { const e = new Error(j.error.message); e.status = j.error.status; throw e; }
  return j.result;
}
const refused = async (p, status) => {
  try { await p; } catch (e) { if (status) assert.equal(e.status, status, e.message); return e; }
  throw new Error('expected a refusal');
};
const tokenOf = (link) => Object.fromEntries(new URLSearchParams(link.split('#')[1]));

let owner;
before(async () => {
  // The owner: an account whose confirmed email is in OWNER_EMAILS (functions/.env.demo-askholybible).
  const s = await idp('signUp', { email: 'owner@example.com', password: 'secret123' }).catch(() => idp('signInWithPassword', { email: 'owner@example.com', password: 'secret123' }));
  await auth.updateUser(s.localId, { displayName: 'Owner', emailVerified: true });
  owner = { uid: s.localId, email: 'owner@example.com' };
  owner.refresh = async () => { owner.token = (await idp('signInWithPassword', { email: 'owner@example.com', password: 'secret123' })).idToken; };
  await owner.refresh();
  owner.call = (fn, data = {}) => call(fn, data, owner.token);
  await owner.call('claimOwner');
  await owner.refresh();
});

/** A new active church with its pastor (through a real owner invitation). */
async function churchWithPastor(label) {
  const pastor = await person(`pastor${label}`);
  const inv = await owner.call('createInvitation', { kind: 'pastor', email: pastor.email });
  const t = tokenOf(inv.link);
  const r = await pastor.call('redeemInvitation', { id: t.i, token: t.t, church: { name: `St. ${label}`, city: 'Cairo', language: 'ar' } });
  return { pastor, churchId: r.churchId };
}
async function addMember(churchId, p, role = 'member') {
  await db.doc(`memberships/${churchId}_${p.uid}`).set({ churchId, uid: p.uid, role, status: 'active', displayName: p.name, createdAt: Timestamp.now() });
}
async function addPost(churchId, authorId, extra = {}) {
  const ref = db.collection('posts').doc();
  await ref.set({ churchId, authorId, kind: 'post', visibility: 'members', text: 'Peace', status: 'visible', churchOk: true, createdAt: Timestamp.now(), ...extra });
  return ref.id;
}

// ---------- owner ----------
test('only listed, confirmed emails become the owner', async () => {
  const eve = await person('eve');
  await refused(eve.call('claimOwner'), 'PERMISSION_DENIED');
  const claims = (await auth.getUser(owner.uid)).customClaims;
  assert.equal(claims.owner, true);
  await refused(eve.call('setChurchStatus', { churchId: 'x', status: 'active' }), 'PERMISSION_DENIED');
  await refused(eve.call('ownerOverview'), 'PERMISSION_DENIED');
});

test('only the owner can manage global AI credentials and reads never return the key', async () => {
  const ref = db.doc('private/globalAI');
  const previous = await ref.get();
  try {
    const saved = await owner.call('setGlobalAIConfig', { provider: 'openai', apiKey: 'server-only-test-key' });
    assert.deepEqual(saved, { provider: 'openai', configured: true });
    assert.deepEqual(await owner.call('getGlobalAIConfig'), { provider: 'openai', configured: true });
    assert.equal((await ref.get()).get('apiKey'), 'server-only-test-key');
    await refused(person('reader').then((p) => p.call('getGlobalAIConfig')), 'PERMISSION_DENIED');

    await owner.call('setGlobalAIConfig', { provider: 'builtin' });
    assert.deepEqual(await owner.call('getGlobalAIConfig'), { provider: 'builtin', configured: false });
    assert.equal((await ref.get()).get('apiKey'), undefined);
  } finally {
    if (previous.exists) await ref.set(previous.data());
    else await ref.delete();
  }
});

test('service keys: only the owner sees or sets them, bad keys are refused, a stored key can be removed', async () => {
  const ref = db.doc('private/serviceKeys');
  const previous = await ref.get();
  try {
    const before = await owner.call('getServiceKeys');
    assert.deepEqual(Object.keys(before).sort(), ['horde', 'youtube']);
    for (const s of Object.values(before)) assert.ok(['console', 'server', 'none'].includes(s.source));
    await refused(person('reader').then((p) => p.call('getServiceKeys')), 'PERMISSION_DENIED');
    await refused(person('reader').then((p) => p.call('setServiceKey', { name: 'youtube', key: 'x' })), 'PERMISSION_DENIED');
    await refused(owner.call('setServiceKey', { name: 'nope', key: 'abc' }), 'INVALID_ARGUMENT');
    await refused(owner.call('setServiceKey', { name: 'youtube', key: 'has spaces in it' }), 'INVALID_ARGUMENT');
    // a made-up key: YouTube says it is not valid (or cannot be reached); either way nothing is saved
    await refused(owner.call('setServiceKey', { name: 'youtube', key: 'AIzaNotARealKey000000000000000000000000' }), 'FAILED_PRECONDITION');
    assert.equal((await ref.get()).get('youtube'), undefined);

    // a key put there by the server side shows as set, with only its last 4 letters, and the owner can remove it
    await ref.set({ youtube: 'stored-test-key-1234' }, { merge: true });
    await new Promise((r) => setTimeout(r, 61_000)); // the functions cache the keys for a minute
    const now = await owner.call('getServiceKeys');
    assert.deepEqual(now.youtube, { configured: true, source: 'console', hint: '…1234' });
    assert.ok(!JSON.stringify(now).includes('stored-test-key'));
    const removed = await owner.call('setServiceKey', { name: 'youtube', key: '' });
    assert.notEqual(removed.youtube.source, 'console');
    assert.equal((await ref.get()).get('youtube'), undefined);
  } finally {
    if (previous.exists) await ref.set(previous.data());
    else await ref.delete();
  }
});

// ---------- invitations ----------
test('a pastor invitation: preview, wrong person, unconfirmed email, redemption, and never twice', async () => {
  const anna = await person('anna');
  const mallory = await person('mallory');
  const inv = await owner.call('createInvitation', { kind: 'pastor', email: anna.email.toUpperCase() });
  assert.match(inv.link, /^https:\/\/askholybible\.com\/invite\.html#i=\w+&t=[\w-]{40,}$/);
  const t = tokenOf(inv.link);
  const stored = (await db.doc(`invitations/${t.i}`).get()).data();
  assert.equal(stored.email, anna.email);
  assert.ok(!JSON.stringify(stored).includes(t.t), 'the token itself is never stored');
  assert.ok(stored.expiresAt.toMillis() - Date.now() > 23.9 * 3_600_000 && stored.expiresAt.toMillis() - Date.now() <= 24 * 3_600_000);

  const preview = await mallory.call('previewInvitation', { id: t.i, token: t.t });
  assert.equal(preview.state, 'valid');
  assert.equal(preview.forYou, false);
  assert.ok(!preview.emailHint.includes(anna.email.split('@')[0]));
  await refused(mallory.call('redeemInvitation', { id: t.i, token: t.t, church: { name: 'Fake' } }), 'PERMISSION_DENIED');
  await refused(anna.call('redeemInvitation', { id: t.i, token: 'x'.repeat(43), church: { name: 'Mine' } }), 'NOT_FOUND');
  await refused(call('redeemInvitation', { id: t.i, token: t.t, church: { name: 'Mine' } }), 'UNAUTHENTICATED');

  const r = await anna.call('redeemInvitation', { id: t.i, token: t.t, church: { name: 'St. Anna', city: 'Alexandria', language: 'ar' } });
  assert.equal(r.churchStatus, 'active'); // invited by the owner
  const church = (await db.doc(`churches/${r.churchId}`).get()).data();
  assert.equal(church.pastorUid, anna.uid);
  assert.ok(church.searchTokens.includes('st') && church.searchTokens.includes('alex'));
  assert.equal((await db.doc(`memberships/${r.churchId}_${anna.uid}`).get()).get('role'), 'pastor');
  await refused(anna.call('redeemInvitation', { id: t.i, token: t.t, church: { name: 'Again' } }), 'FAILED_PRECONDITION');
  assert.equal((await mallory.call('previewInvitation', { id: t.i, token: t.t })).state, 'used');
  const audit = await db.collection('auditEvents').where('invitationId', '==', t.i).get();
  assert.deepEqual(audit.docs.map((d) => d.get('event')).sort(), ['invitation.created', 'invitation.redeemed']);
});

test('an unconfirmed email cannot redeem, and nobody can create an invitation without the right role', async () => {
  const unverified = await person('ursula', { verified: false });
  const inv = await owner.call('createInvitation', { kind: 'pastor', email: unverified.email });
  const t = tokenOf(inv.link);
  await refused(unverified.call('redeemInvitation', { id: t.i, token: t.t, church: { name: 'X' } }), 'FAILED_PRECONDITION');
  const member = await person('mike');
  await refused(member.call('createInvitation', { kind: 'pastor', email: 'a@b.cd' }), 'PERMISSION_DENIED');
  await refused(unverified.call('createInvitation', { kind: 'pastor', email: 'a@b.cd' }), 'FAILED_PRECONDITION');
});

test('expired and revoked invitations never work', async () => {
  const bea = await person('bea');
  const a = tokenOf((await owner.call('createInvitation', { kind: 'pastor', email: bea.email })).link);
  await db.doc(`invitations/${a.i}`).update({ expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
  await refused(bea.call('redeemInvitation', { id: a.i, token: a.t, church: { name: 'Late' } }), 'DEADLINE_EXCEEDED');
  const b = tokenOf((await owner.call('createInvitation', { kind: 'pastor', email: bea.email })).link);
  await refused(bea.call('revokeInvitation', { id: b.i }), 'PERMISSION_DENIED'); // only its sender
  await owner.call('revokeInvitation', { id: b.i });
  await refused(bea.call('redeemInvitation', { id: b.i, token: b.t, church: { name: 'Revoked' } }), 'FAILED_PRECONDITION');
  await refused(owner.call('revokeInvitation', { id: b.i }), 'FAILED_PRECONDITION');
});

test('two redemptions of one invitation at the same moment: exactly one succeeds', async () => {
  const cara = await person('cara');
  const t = tokenOf((await owner.call('createInvitation', { kind: 'pastor', email: cara.email })).link);
  const tries = await Promise.allSettled([1, 2, 3, 4].map((n) => cara.call('redeemInvitation', { id: t.i, token: t.t, church: { name: `Race ${n}` } })));
  assert.equal(tries.filter((x) => x.status === 'fulfilled').length, 1);
  const churches = await db.collection('churches').where('pastorUid', '==', cara.uid).get();
  assert.equal(churches.size, 1);
});

test('pastors invite pastors (pending until the owner approves, limited per day) and teachers for their own church only', async () => {
  const { pastor, churchId } = await churchWithPastor('Mina');
  const other = await churchWithPastor('Kyrillos');
  const dan = await person('dan');
  const t = tokenOf((await pastor.call('createInvitation', { kind: 'pastor', email: dan.email })).link);
  const r = await dan.call('redeemInvitation', { id: t.i, token: t.t, church: { name: 'St. Dan' } });
  assert.equal(r.churchStatus, 'pending');
  await refused(dan.call('createInvitation', { kind: 'pastor', email: 'z@z.zz' }), 'FAILED_PRECONDITION');
  await owner.call('setChurchStatus', { churchId: r.churchId, status: 'active' });
  assert.equal((await db.doc(`churches/${r.churchId}`).get()).get('status'), 'active');
  // per-day limit (3 by default; one used above)
  await pastor.call('createInvitation', { kind: 'pastor', email: 'p2@example.com' });
  await pastor.call('createInvitation', { kind: 'pastor', email: 'p3@example.com' });
  await refused(pastor.call('createInvitation', { kind: 'pastor', email: 'p4@example.com' }), 'RESOURCE_EXHAUSTED');

  const tess = await person('tess');
  await refused(pastor.call('createInvitation', { kind: 'teacher', email: tess.email, churchId: other.churchId }), 'PERMISSION_DENIED');
  const tt = tokenOf((await pastor.call('createInvitation', { kind: 'teacher', email: tess.email, churchId })).link);
  const tr = await tess.call('redeemInvitation', { id: tt.i, token: tt.t });
  assert.equal(tr.role, 'teacher');
  assert.equal((await db.doc(`memberships/${churchId}_${tess.uid}`).get()).get('role'), 'teacher');
  await refused(tess.call('createInvitation', { kind: 'teacher', email: 'q@q.qq', churchId }), 'PERMISSION_DENIED');
  await until(async () => (await db.doc(`churches/${churchId}`).get()).get('teacherCount') === 1, 'teacher count');
});

// ---------- members and teachers ----------
test('pastors manage church members; teachers may only block or unblock ordinary members', async () => {
  const { pastor, churchId } = await churchWithPastor('Paul');
  const other = await churchWithPastor('Peter');
  const teacher = await person('tim');
  const joiner = await person('joy');
  await addMember(churchId, teacher, 'teacher');
  await db.doc(`memberships/${churchId}_${joiner.uid}`).set({ churchId, uid: joiner.uid, role: 'member', status: 'pending', createdAt: Timestamp.now() });
  await refused(teacher.call('setMember', { churchId, uid: joiner.uid, action: 'approve' }), 'PERMISSION_DENIED');
  await refused(teacher.call('setMember', { churchId, uid: joiner.uid, action: 'ban' }), 'FAILED_PRECONDITION');
  await refused(other.pastor.call('setMember', { churchId, uid: joiner.uid, action: 'approve' }), 'PERMISSION_DENIED');
  await refused(joiner.call('setMember', { churchId, uid: joiner.uid, action: 'approve' }), 'INVALID_ARGUMENT');
  await pastor.call('setMember', { churchId, uid: joiner.uid, action: 'approve' });
  await pastor.call('setMember', { churchId, uid: joiner.uid, action: 'makeTeacher' });
  assert.equal((await db.doc(`memberships/${churchId}_${joiner.uid}`).get()).get('role'), 'teacher');
  await refused(teacher.call('setMember', { churchId, uid: joiner.uid, action: 'ban' }), 'PERMISSION_DENIED');
  await pastor.call('setMember', { churchId, uid: joiner.uid, action: 'makeMember' });
  await teacher.call('setMember', { churchId, uid: joiner.uid, action: 'ban' });
  assert.equal((await db.doc(`memberships/${churchId}_${joiner.uid}`).get()).get('status'), 'banned');
  await refused(teacher.call('setMember', { churchId, uid: joiner.uid, action: 'remove' }), 'PERMISSION_DENIED');
  await teacher.call('setMember', { churchId, uid: joiner.uid, action: 'unban' });
  assert.equal((await db.doc(`memberships/${churchId}_${joiner.uid}`).get()).get('status'), 'active');
  await pastor.call('setMember', { churchId, uid: joiner.uid, action: 'makeTeacher' });
  await pastor.call('setMember', { churchId, uid: joiner.uid, action: 'ban' });
  assert.deepEqual(
    (({ role, status }) => ({ role, status }))((await db.doc(`memberships/${churchId}_${joiner.uid}`).get()).data()),
    { role: 'teacher', status: 'banned' },
  );
  await pastor.call('setMember', { churchId, uid: joiner.uid, action: 'unban' });
  assert.deepEqual(
    (({ role, status }) => ({ role, status }))((await db.doc(`memberships/${churchId}_${joiner.uid}`).get()).data()),
    { role: 'teacher', status: 'active' },
  );
  await refused(other.pastor.call('setMember', { churchId, uid: pastor.uid, action: 'remove' }), 'PERMISSION_DENIED');
  const n = await until(async () => (await db.collection(`users/${joiner.uid}/notifications`).where('kind', '==', 'membershipApproved').get()).size, 'approval notice');
  assert.equal(n, 1);
});

test('the owner hands a church to another member; the old pastor becomes a member', async () => {
  const { pastor, churchId } = await churchWithPastor('Moses');
  const aaron = await person('aaron');
  await addMember(churchId, aaron);
  await refused(pastor.call('transferPastor', { churchId, toUid: aaron.uid }), 'PERMISSION_DENIED');
  await owner.call('transferPastor', { churchId, toUid: aaron.uid });
  assert.equal((await db.doc(`churches/${churchId}`).get()).get('pastorUid'), aaron.uid);
  assert.equal((await db.doc(`memberships/${churchId}_${pastor.uid}`).get()).get('role'), 'member');
});

test('a church without an invitation can ask; only the owner\'s approval creates it', async () => {
  const req = await person('ruth');
  const { id } = await req.call('requestChurch', { name: 'St. Ruth', city: 'Giza', language: 'ar', contact: '+20 100' });
  await refused(req.call('requestChurch', { name: 'Again' }), 'ALREADY_EXISTS'); // one open request at a time
  assert.equal((await db.collection('churches').where('pastorUid', '==', req.uid).get()).size, 0);
  await refused(req.call('reviewChurchRequest', { id, approve: true }), 'PERMISSION_DENIED');
  const { churchId } = await owner.call('reviewChurchRequest', { id, approve: true });
  assert.equal((await db.doc(`churches/${churchId}`).get()).get('status'), 'active');
});

test('a YouTube channel is used only after the owner approves it', async () => {
  const { pastor, churchId } = await churchWithPastor('Luke');
  await refused(pastor.call('proposeChannel', { churchId, channel: 'https://youtube.com/@somebody' }), 'INVALID_ARGUMENT');
  const { channelId } = await pastor.call('proposeChannel', { churchId, channel: 'https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv' });
  const ch = (await db.doc(`churches/${churchId}`).get()).data();
  assert.equal(ch.youtubeChannelId, null);
  assert.equal(ch.youtubeRequest.channelId, channelId);
  await refused(pastor.call('updateChurchAdmin', { churchId, youtubeChannelId: channelId }), 'PERMISSION_DENIED');
  await owner.call('updateChurchAdmin', { churchId, youtubeChannelId: channelId });
  assert.equal((await db.doc(`churches/${churchId}`).get()).get('youtubeChannelId'), channelId);
});

// ---------- comments, reactions, reports, moderation ----------
test('comments: members of the church only, no links from members, one level of replies, counted by the backend', async () => {
  const { pastor, churchId } = await churchWithPastor('John');
  const mary = await person('mary');
  const stranger = await person('stranger');
  await addMember(churchId, mary);
  const postId = await addPost(churchId, pastor.uid, { visibility: 'public' });
  await refused(stranger.call('addComment', { postId, text: 'hello' }), 'PERMISSION_DENIED');
  await refused(mary.call('addComment', { postId, text: 'see https://evil.example/win' }), 'INVALID_ARGUMENT');
  await refused(mary.call('addComment', { postId, text: 'x'.repeat(2001) }), 'INVALID_ARGUMENT');
  const { id } = await mary.call('addComment', { postId, text: 'Amen, thank you' });
  await refused(mary.call('addComment', { postId, text: 'again' }), 'RESOURCE_EXHAUSTED'); // the cooldown
  const reply = await pastor.call('addComment', { postId, text: 'Welcome, Mary', parentId: id });
  await wait(15_500);
  await refused(mary.call('addComment', { postId, text: 'reply to a reply', parentId: reply.id }), 'INVALID_ARGUMENT');
  await until(async () => (await db.doc(`posts/${postId}`).get()).get('commentCount') === 2, 'comment count');
  await until(async () => (await db.collection(`users/${mary.uid}/notifications`).where('kind', '==', 'reply').get()).size === 1, 'reply notice');
});

test('reactions are counted by the backend, and the author hears once a day', async () => {
  const { pastor, churchId } = await churchWithPastor('James');
  const postId = await addPost(churchId, pastor.uid);
  for (const [uid, kind] of [['u1', 'amen'], ['u2', 'amen'], ['u3', 'pray']]) await db.doc(`posts/${postId}/reactions/${uid}`).set({ kind });
  await until(async () => (await db.doc(`posts/${postId}`).get()).get('reactionCount') === 3, 'reaction count');
  await db.doc(`posts/${postId}/reactions/u2`).set({ kind: 'heart' });
  await db.doc(`posts/${postId}/reactions/u3`).delete();
  await until(async () => {
    const p = (await db.doc(`posts/${postId}`).get()).data();
    return p.reactionCount === 2 && p.reactions.amen === 1 && p.reactions.heart === 1 && p.reactions.pray === 0;
  }, 'reaction totals');
  const notes = await db.collection(`users/${pastor.uid}/notifications`).where('kind', '==', 'reactions').get();
  assert.equal(notes.size, 1);
});

test('an announcement reaches every member once (only teachers when it is for them); ordinary posts reach nobody', async () => {
  const { pastor, churchId } = await churchWithPastor('Abraam');
  const mary = await person('mary');
  const tom = await person('tom');
  await addMember(churchId, mary);
  await addMember(churchId, tom, 'teacher');
  const ann = await addPost(churchId, pastor.uid, { kind: 'announcement', churchName: 'St. Abraam', text: 'Liturgy at 7 tomorrow' });
  const notice = (p, id) => db.doc(`users/${p.uid}/notifications/ann_${id}`).get();
  const got = await until(async () => {
    const [m, t] = await Promise.all([notice(mary, ann), notice(tom, ann)]);
    return m.exists && t.exists && m;
  }, 'the announcement notices');
  assert.equal(got.get('kind'), 'announcement');
  assert.equal(got.get('text'), 'Liturgy at 7 tomorrow');
  assert.equal(got.get('churchName'), 'St. Abraam');
  assert.equal((await notice(pastor, ann)).exists, false, 'not to its author');
  const forTeachers = await addPost(churchId, pastor.uid, { kind: 'announcement', visibility: 'teachers', text: 'Servants meet at 6' });
  await until(async () => (await notice(tom, forTeachers)).exists, 'the teachers\' notice');
  const post = await addPost(churchId, pastor.uid, { text: 'A photo from the trip' });
  await wait(1500);
  assert.equal((await notice(mary, forTeachers)).exists, false, 'members do not get the teachers\' announcement');
  assert.equal((await db.collection(`users/${mary.uid}/notifications`).where('postId', '==', post).get()).size, 0);

  // A teacher announces too, with their name; nobody outside the church hears, and someone outside it cannot announce.
  const stranger = await person('stranger');
  const byTeacher = await addPost(churchId, tom.uid, { kind: 'announcement', churchName: 'St. Abraam', authorName: 'Tom', text: 'Bring your Bibles' });
  const heard = await until(async () => { const n = await notice(mary, byTeacher); return n.exists && n; }, 'the announcement by a teacher');
  assert.equal(heard.get('name'), 'tom');
  assert.equal(heard.get('role'), 'teacher');
  assert.equal((await notice(tom, byTeacher)).exists, false, 'not to the teacher who sent it');
  const byStranger = await addPost(churchId, stranger.uid, { kind: 'announcement', text: 'Not from this church' });
  // Five a day reach phones (announcementsPerDay): the teacher's sixth still shows in the church, without notices.
  const all = [byTeacher];
  for (let i = 0; i < 5; i++) all.push(await addPost(churchId, tom.uid, { kind: 'announcement', text: `Note ${i}` }));
  const reached = async () => (await Promise.all(all.map((id) => notice(mary, id)))).filter((n) => n.exists).length;
  await until(async () => (await reached()) >= 5, 'five announcements');
  await wait(2000);
  assert.equal(await reached(), 5, 'the sixth of the day reaches nobody');
  assert.equal((await notice(mary, byStranger)).exists, false, 'someone outside the church cannot announce');
  assert.equal((await notice(stranger, byTeacher)).exists, false, 'nobody outside the church hears');
});

test('classes: the backend counts admitted members, tells the teacher and the class, and cleans up after them', async () => {
  const { pastor, churchId } = await churchWithPastor('Timothy');
  const k = db.collection('classes').doc();
  await k.set({ churchId, churchName: 'x', teacherId: pastor.uid, teacherName: 'Pastor', title: 'Bible study', access: 'approval', status: 'active', churchOk: true, createdAt: Timestamp.now() });
  for (const uid of ['s1', 's2']) await db.doc(`memberships/${churchId}_${uid}`).set({ churchId, uid, role: 'member', status: 'active' });
  await k.collection('enrollments').doc('s1').set({ uid: 's1', churchId, displayName: 'Sara', status: 'pending', createdAt: Timestamp.now() });
  await k.collection('enrollments').doc('s2').set({ uid: 's2', churchId, displayName: 'Sam', status: 'active', createdAt: Timestamp.now() });
  await until(async () => (await db.doc(`users/${pastor.uid}/notifications/class_${k.id}_s1`).get()).exists, 'the teacher hears about the request');
  await until(async () => (await k.get()).get('memberCount') === 1, 'one admitted');
  await k.collection('enrollments').doc('s1').update({ status: 'active' });
  await until(async () => (await k.get()).get('memberCount') === 2, 'two admitted');
  await until(async () => (await db.collection('users/s1/notifications').where('kind', '==', 'classApproved').get()).size === 1, 'the reader hears they were admitted');
  // A new lesson: everyone admitted hears, its author does not.
  const l = await k.collection('lessons').add({ title: 'Lesson 1', body: '', authorId: pastor.uid, createdAt: Timestamp.now() });
  await until(async () => (await db.doc(`users/s1/notifications/lesson_${l.id}`).get()).exists && (await db.doc(`users/s2/notifications/lesson_${l.id}`).get()).exists, 'lesson notices');
  assert.equal((await db.doc(`users/${pastor.uid}/notifications/lesson_${l.id}`).get()).exists, false);
  // Leaving the church leaves its classes.
  await db.doc(`memberships/${churchId}_s2`).delete();
  await until(async () => !(await k.collection('enrollments').doc('s2').get()).exists, 'enrollment removed with the membership');
  await until(async () => (await k.get()).get('memberCount') === 1, 'count after leaving');
  // A suspended church's classes leave the public list; a deleted class takes its lessons and enrollments with it.
  await owner.call('setChurchStatus', { churchId, status: 'suspended', reason: 'test' });
  await until(async () => (await k.get()).get('churchOk') === false, 'the class follows its church');
  await k.delete();
  await until(async () => (await k.collection('lessons').get()).empty && (await k.collection('enrollments').get()).empty, 'class contents removed');
});

test('class codes: the teacher or the pastor makes them; members join with the right one; wrong tries are limited', async () => {
  const { pastor, churchId } = await churchWithPastor('Philip');
  const other = await churchWithPastor('Andrew');
  const [teacher, teacher2, kid, guesser, racer, late, outsider] = await Promise.all(['tina', 'tom', 'kyrillos', 'gus', 'rita', 'lea', 'olga'].map((n) => person(n)));
  await addMember(churchId, teacher, 'teacher');
  await addMember(churchId, teacher2, 'teacher');
  for (const p of [kid, guesser, racer, late]) await addMember(churchId, p);
  const k = db.collection('classes').doc();
  await k.set({ churchId, churchName: 'St. Philip', teacherId: teacher.uid, teacherName: 'Tina', title: 'Sunday school – juniors', kind: 'class', status: 'active', churchOk: true, createdAt: Timestamp.now() });
  const meeting = db.collection('classes').doc();
  await meeting.set({ churchId, churchName: 'St. Philip', teacherId: pastor.uid, teacherName: 'Pastor', title: 'Youth meeting', kind: 'meeting', status: 'active', churchOk: true, createdAt: Timestamp.now() });

  // Only the class's own teacher or the church's pastor makes a code; a meeting has none.
  await refused(teacher2.call('newClassCode', { classId: k.id }), 'PERMISSION_DENIED');
  await refused(kid.call('newClassCode', { classId: k.id }), 'PERMISSION_DENIED');
  await refused(other.pastor.call('newClassCode', { classId: k.id }), 'PERMISSION_DENIED');
  await refused(teacher.call('newClassCode', { classId: k.id, length: 3 }), 'INVALID_ARGUMENT');
  await refused(teacher.call('newClassCode', { classId: k.id, length: 7 }), 'INVALID_ARGUMENT');
  await refused(pastor.call('newClassCode', { classId: meeting.id }), 'FAILED_PRECONDITION');
  const first = (await teacher.call('newClassCode', { classId: k.id, length: 4 })).code;
  assert.match(first, /^\d{4}$/);
  assert.equal((await k.collection('secret').doc('code').get()).get('code'), first);
  assert.equal((await db.doc(`classCodes/${churchId}_${first}`).get()).get('classId'), k.id);
  assert.equal((await k.get()).get('code'), undefined, 'never on the public class page');
  const code = (await pastor.call('newClassCode', { classId: k.id })).code; // 6 digits when no length is given
  assert.match(code, /^\d{6}$/);
  assert.equal((await db.doc(`classCodes/${churchId}_${first}`).get()).exists, false, 'the old code stops working');

  // Joining: only an active member of the church, only with the right code (typed in Arabic digits too).
  const wrong = code.replace(/^./, (d) => String((Number(d) + 1) % 10));
  await refused(outsider.call('joinClass', { churchId, code }), 'FAILED_PRECONDITION');
  await refused(kid.call('joinClass', { churchId, code: '12' }), 'INVALID_ARGUMENT');
  await refused(kid.call('joinClass', { churchId: other.churchId, code }), 'FAILED_PRECONDITION');
  await refused(kid.call('joinClass', { churchId, code: first }), 'NOT_FOUND');
  const arabic = code.replace(/\d/g, (d) => String.fromCharCode(0x660 + Number(d)));
  assert.deepEqual(await kid.call('joinClass', { churchId, code: arabic }), { classId: k.id, title: 'Sunday school – juniors', already: false });
  const e = await k.collection('enrollments').doc(kid.uid).get();
  assert.equal(e.get('status'), 'active');
  assert.equal(e.get('via'), 'code');
  assert.equal((await kid.call('joinClass', { churchId, code })).already, true);
  assert.equal((await teacher.call('joinClass', { churchId, code })).already, true, 'its teacher leads it already');
  assert.equal((await k.collection('enrollments').doc(teacher.uid).get()).exists, false);
  assert.equal(((await db.doc(`rate/${kid.uid}`).get()).get('classCodeTries') || []).length, 1, 'only the wrong try counts');
  await until(async () => (await k.get()).get('memberCount') === 1, 'one student');
  await until(async () => (await db.doc(`users/${teacher.uid}/notifications/class_${k.id}_${kid.uid}`).get()).get('kind') === 'classJoined', 'the teacher hears who joined');

  // Five wrong codes, then even the right one waits; many tries sent at the same moment are all counted.
  for (let i = 0; i < 5; i++) await refused(guesser.call('joinClass', { churchId, code: wrong }), 'NOT_FOUND');
  await refused(guesser.call('joinClass', { churchId, code }), 'RESOURCE_EXHAUSTED');
  const burst = await Promise.allSettled(Array.from({ length: 12 }, () => racer.call('joinClass', { churchId, code: wrong })));
  assert.ok(burst.every((r) => r.status === 'rejected'));
  assert.ok(burst.filter((r) => r.reason.status === 'NOT_FOUND').length <= 5, 'no more than five codes were looked up');
  await refused(racer.call('joinClass', { churchId, code }), 'RESOURCE_EXHAUSTED');

  // A closed class takes nobody; reopened, its code works again.
  await k.update({ status: 'archived' });
  await refused(late.call('joinClass', { churchId, code }), 'FAILED_PRECONDITION');
  await k.update({ status: 'active' });

  // A class's lessons notify its students; a meeting's topics notify nobody.
  await meeting.collection('lessons').add({ title: 'Topic 1', body: '', authorId: pastor.uid, createdAt: Timestamp.now() });
  const l = await k.collection('lessons').add({ title: 'Lesson 1', body: '', authorId: teacher.uid, createdAt: Timestamp.now() });
  await until(async () => (await db.doc(`users/${kid.uid}/notifications/lesson_${l.id}`).get()).exists, 'the student hears about the lesson');
  await wait(1500);
  assert.equal((await db.collection(`users/${kid.uid}/notifications`).where('className', '==', 'Youth meeting').get()).size, 0);

  // Deleting the class takes its code with it.
  await k.delete();
  await until(async () => !(await db.doc(`classCodes/${churchId}_${code}`).get()).exists && !(await k.collection('secret').doc('code').get()).exists, 'the code goes with the class');
  await refused(late.call('joinClass', { churchId, code }), 'NOT_FOUND');
});

test('reports are filed under the real church, and enough reports hide the item', async () => {
  const { pastor, churchId } = await churchWithPastor('Jude');
  const postId = await addPost(churchId, pastor.uid, { visibility: 'public' });
  for (const who of ['r1', 'r2', 'r3']) await db.collection('reports').add({ reporterId: who, target: `posts/${postId}`, category: 'spam', createdAt: Timestamp.now() });
  await until(async () => (await db.doc(`posts/${postId}`).get()).get('status') === 'hidden', 'auto-hide');
  const reports = await db.collection('reports').where('target', '==', `posts/${postId}`).get();
  assert.ok(reports.docs.every((d) => d.get('churchId') === churchId));
});

test('moderation: the church\'s own pastor or the owner; a removed item stays removed for pastors', async () => {
  const { pastor, churchId } = await churchWithPastor('Mark');
  const other = await churchWithPastor('Thomas');
  const postId = await addPost(churchId, pastor.uid);
  await refused(other.pastor.call('moderate', { target: `posts/${postId}`, action: 'hide' }), 'PERMISSION_DENIED');
  await pastor.call('moderate', { target: `posts/${postId}`, action: 'hide', reason: 'off topic' });
  await owner.call('moderate', { target: `posts/${postId}`, action: 'remove', reason: 'abuse' });
  await refused(pastor.call('moderate', { target: `posts/${postId}`, action: 'restore' }), 'PERMISSION_DENIED');
  const actions = await db.collection('moderationActions').where('target', '==', `posts/${postId}`).get();
  assert.equal(actions.size, 2);
});

test('suspending a church takes its posts out of public lists, and restoring brings them back', async () => {
  const { pastor, churchId } = await churchWithPastor('Silas');
  const postId = await addPost(churchId, pastor.uid, { visibility: 'public' });
  await owner.call('setChurchStatus', { churchId, status: 'suspended', reason: 'impersonation report' });
  await until(async () => (await db.doc(`posts/${postId}`).get()).get('churchOk') === false, 'posts hidden');
  await owner.call('setChurchStatus', { churchId, status: 'active' });
  await until(async () => (await db.doc(`posts/${postId}`).get()).get('churchOk') === true, 'posts back');
});

// ---------- photos ----------
test('a photo is resized, its location removed, a thumbnail made, and the original deleted', async () => {
  const { pastor, churchId } = await churchWithPastor('Luke2');
  const postId = await addPost(churchId, pastor.uid, { attachments: [{ name: 'p1', status: 'pending' }, { name: 'bad', status: 'pending' }] });
  const jpeg = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#a33' } })
    .withExif({ IFD0: { Copyright: 'Someone', ImageDescription: 'GPS here' } }).jpeg().toBuffer();
  await bucket.file(`uploads/${churchId}/${pastor.uid}/${postId}/p1.jpg`).save(jpeg, { contentType: 'image/jpeg' });
  await bucket.file(`uploads/${churchId}/${pastor.uid}/${postId}/bad.jpg`).save(Buffer.from('<html>not an image</html>'), { contentType: 'image/jpeg' });
  const att = await until(async () => {
    const a = (await db.doc(`posts/${postId}`).get()).get('attachments');
    return a.every((x) => x.status !== 'pending') && a;
  }, 'processing', 40000);
  const good = att.find((a) => a.name === 'p1');
  assert.equal(good.status, 'ready');
  assert.equal(good.w, 1600);
  assert.equal(att.find((a) => a.name === 'bad').status, 'failed');
  const [full] = await bucket.file(good.path).download();
  const meta = await sharp(full).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.exif, undefined);
  const [thumb] = await bucket.file(good.thumb).download();
  assert.ok((await sharp(thumb).metadata()).width <= 480);
  const [left] = await bucket.getFiles({ prefix: `uploads/${churchId}/` });
  assert.equal(left.length, 0);
});

test('an upload for a post that is not the uploader\'s is thrown away', async () => {
  const { pastor, churchId } = await churchWithPastor('Titus');
  const postId = await addPost(churchId, 'someoneElse', { attachments: [{ name: 'p1', status: 'pending' }] });
  const jpeg = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } }).jpeg().toBuffer();
  await bucket.file(`uploads/${churchId}/${pastor.uid}/${postId}/p1.jpg`).save(jpeg, { contentType: 'image/jpeg' });
  await until(async () => !(await bucket.file(`uploads/${churchId}/${pastor.uid}/${postId}/p1.jpg`).exists())[0], 'deletion');
  assert.equal((await db.doc(`posts/${postId}`).get()).get('attachments')[0].status, 'pending');
});

// ---------- accounts and dashboard ----------
test('deleting an account erases its data and memberships, keeps comments anonymous, and flags a pastorless church', async () => {
  const { pastor, churchId } = await churchWithPastor('Gone');
  const postId = await addPost(churchId, pastor.uid);
  await db.collection(`posts/${postId}/comments`).add({ authorId: pastor.uid, authorName: 'Pastor Gone', text: 'hi', status: 'visible', parentId: null });
  await db.doc(`userData/${pastor.uid}`).set({ json: '{}' });
  await until(async () => (await db.doc(`users/${pastor.uid}`).get()).exists, 'profile row');
  await auth.deleteUser(pastor.uid);
  await until(async () => !(await db.doc(`memberships/${churchId}_${pastor.uid}`).get()).exists, 'membership removed');
  assert.equal((await db.doc(`userData/${pastor.uid}`).get()).exists, false);
  assert.equal((await db.doc(`churches/${churchId}`).get()).get('needsPastor'), true);
  const c = await db.collection(`posts/${postId}/comments`).get();
  assert.equal(c.docs[0].get('authorName'), 'Former member');
});

test('a church can have several pastors: invited by its pastor or the owner, managed by the lead pastor, and replaced as lead when their account goes', async () => {
  const { pastor: lead, churchId } = await churchWithPastor('Many');
  // the lead pastor invites a second pastor into the same church: no church details are asked or needed
  const second = await person('second');
  const a = tokenOf((await lead.call('createInvitation', { kind: 'pastor', email: second.email, churchId })).link);
  assert.equal((await second.call('previewInvitation', { id: a.i, token: a.t })).newChurch, false);
  assert.deepEqual(await second.call('redeemInvitation', { id: a.i, token: a.t }), { churchId, churchStatus: 'active', role: 'pastor' });
  assert.equal((await db.doc(`churches/${churchId}`).get()).get('pastorUid'), lead.uid); // the lead stays the lead
  assert.equal((await db.doc(`memberships/${churchId}_${second.uid}`).get()).get('role'), 'pastor');
  // the second pastor manages members as the first does
  const mary = await person('mary');
  await addMember(churchId, mary);
  await second.call('setMember', { churchId, uid: mary.uid, action: 'makeTeacher' });
  // the owner, who is not a member of the church, invites a third pastor and a teacher into it
  const third = await person('third');
  const b = tokenOf((await owner.call('createInvitation', { kind: 'pastor', email: third.email, churchId })).link);
  assert.equal((await third.call('redeemInvitation', { id: b.i, token: b.t })).role, 'pastor');
  const tess = await person('tess');
  const tt = tokenOf((await owner.call('createInvitation', { kind: 'teacher', email: tess.email, churchId })).link);
  assert.equal((await tess.call('redeemInvitation', { id: tt.i, token: tt.t })).role, 'teacher');
  // only the lead pastor (or the owner) changes another pastor's role, only to member or out; the lead changes only
  // through the owner's transfer
  await refused(second.call('setMember', { churchId, uid: third.uid, action: 'remove' }), 'PERMISSION_DENIED');
  await refused(second.call('setMember', { churchId, uid: lead.uid, action: 'remove' }), 'PERMISSION_DENIED');
  await refused(owner.call('setMember', { churchId, uid: lead.uid, action: 'remove' }), 'PERMISSION_DENIED');
  await refused(lead.call('setMember', { churchId, uid: third.uid, action: 'ban' }), 'PERMISSION_DENIED');
  await lead.call('setMember', { churchId, uid: third.uid, action: 'makeMember' });
  assert.equal((await db.doc(`memberships/${churchId}_${third.uid}`).get()).get('role'), 'member');
  // the pastor of another church cannot also be a pastor here
  const { pastor: other } = await churchWithPastor('Elsewhere');
  const c2 = tokenOf((await lead.call('createInvitation', { kind: 'pastor', email: other.email, churchId })).link);
  await refused(other.call('redeemInvitation', { id: c2.i, token: c2.t }), 'FAILED_PRECONDITION');
  // the lead pastor deletes their account: the second pastor becomes the lead, and the church is not flagged
  await auth.deleteUser(lead.uid);
  await until(async () => (await db.doc(`churches/${churchId}`).get()).get('pastorUid') === second.uid, 'new lead pastor');
  assert.notEqual((await db.doc(`churches/${churchId}`).get()).get('needsPastor'), true);
});

test('the owner sees real counts and changes limits; others cannot', async () => {
  const o = await owner.call('ownerOverview');
  assert.ok(o.churches.active >= 1 && o.users >= 1 && typeof o.openReports === 'number');
  await refused(owner.call('setPlatformConfig', { inviteTtlHours: 1000 }), 'INVALID_ARGUMENT');
  await owner.call('setPlatformConfig', { autoHideReports: 3, commentCooldownSeconds: 15 });
  const eve = await person('eve2');
  await refused(eve.call('setPlatformConfig', { aiEnabled: false }), 'PERMISSION_DENIED');
});

// ---------- the owner's control of people and the platform ----------
test('the owner finds anyone by email, name or id, and sees their churches and what they wrote; nobody else can', async () => {
  const { pastor, churchId } = await churchWithPastor('Lookup');
  const sam = await person('samuelfinder');
  await addMember(churchId, sam, 'teacher');
  await addPost(churchId, sam.uid);
  const byEmail = await owner.call('ownerPeople', { q: sam.email });
  assert.equal(byEmail.people.length, 1);
  assert.equal(byEmail.people[0].uid, sam.uid);
  const byName = await owner.call('ownerPeople', { q: 'SAMUELFIND' });
  assert.ok(byName.people.some((p) => p.uid === sam.uid));
  const byId = await owner.call('ownerPeople', { q: sam.uid });
  assert.equal(byId.people[0].email, sam.email);
  assert.ok((await owner.call('ownerPeople', {})).people.length >= 2);
  const who = await owner.call('ownerPerson', { uid: sam.uid });
  assert.equal(who.email, sam.email);
  assert.equal(who.posts, 1);
  assert.deepEqual(who.churches.map((c) => [c.churchId, c.role]), [[churchId, 'teacher']]);
  await refused(pastor.call('ownerPeople', { q: sam.email }), 'PERMISSION_DENIED');
  await refused(pastor.call('ownerPerson', { uid: sam.uid }), 'PERMISSION_DENIED');
  await refused(pastor.call('ownerAccount', { uid: sam.uid, action: 'suspend', reason: 'x' }), 'PERMISSION_DENIED');
  await refused(owner.call('ownerPerson', { uid: 'nobody-with-this-id' }), 'NOT_FOUND');
});

test('suspending an account stops sign-in and new content at once, restoring brings it back, and the owner cannot suspend themselves', async () => {
  const { churchId } = await churchWithPastor('Suspend');
  const sam = await person('samsuspended');
  await addMember(churchId, sam);
  const postId = await addPost(churchId, sam.uid);
  await refused(owner.call('ownerAccount', { uid: sam.uid, action: 'suspend' }), 'INVALID_ARGUMENT'); // a reason is required
  await owner.call('ownerAccount', { uid: sam.uid, action: 'suspend', reason: 'Spam' });
  assert.equal((await auth.getUser(sam.uid)).disabled, true);
  assert.equal((await db.doc(`suspended/${sam.uid}`).get()).get('reason'), 'Spam');
  const held = sam.token;
  await assert.rejects(sam.refresh()); // no new sign-in
  sam.token = held;
  await refused(sam.call('addComment', { postId, text: 'still here' })); // nor with the sign-in already held
  const who = await owner.call('ownerPerson', { uid: sam.uid });
  assert.equal(who.suspendedReason, 'Spam');
  assert.equal(who.activity.find((a) => a.event === 'account.suspend').reason, 'Spam');
  await owner.call('ownerAccount', { uid: sam.uid, action: 'restore' });
  assert.equal((await auth.getUser(sam.uid)).disabled, false);
  assert.equal((await db.doc(`suspended/${sam.uid}`).get()).exists, false);
  await sam.refresh();
  await sam.call('addComment', { postId, text: 'Back again' });
  await refused(owner.call('ownerAccount', { uid: owner.uid, action: 'suspend', reason: 'x' }), 'INVALID_ARGUMENT');
  await refused(owner.call('ownerAccount', { uid: owner.uid, action: 'delete', confirm: owner.email }), 'INVALID_ARGUMENT');
});

test('all of one account\'s posts and comments can be hidden and brought back; items removed by hand stay removed', async () => {
  const { pastor, churchId } = await churchWithPastor('Hide');
  const sam = await person('samhidden');
  await addMember(churchId, sam);
  const p1 = await addPost(churchId, sam.uid);
  const p2 = await addPost(churchId, sam.uid);
  const gone = await addPost(churchId, sam.uid, { status: 'removed' });
  const other = await addPost(churchId, pastor.uid);
  const { id: commentId } = await sam.call('addComment', { postId: other, text: 'Hello' });
  const out = await owner.call('ownerAccount', { uid: sam.uid, action: 'hideContent' });
  assert.equal(out.count, 3);
  const status = async (id) => (await db.doc(`posts/${id}`).get()).get('status');
  assert.equal(await status(p1), 'hidden');
  assert.equal(await status(gone), 'removed');
  assert.equal(await status(other), 'visible');
  assert.equal((await db.doc(`posts/${other}/comments/${commentId}`).get()).get('status'), 'hidden');
  const back = await owner.call('ownerAccount', { uid: sam.uid, action: 'showContent' });
  assert.equal(back.count, 3);
  assert.equal(await status(p2), 'visible');
  assert.equal(await status(gone), 'removed');
  assert.equal((await db.doc(`posts/${p1}`).get()).get('hiddenWithAccount'), undefined);
});

test('the owner can sign someone out, confirm an email, and delete an account only by typing its address', async () => {
  const sam = await person('samconfirm', { verified: false });
  await owner.call('ownerAccount', { uid: sam.uid, action: 'confirmEmail' });
  assert.equal((await auth.getUser(sam.uid)).emailVerified, true);
  const before = (await auth.getUser(sam.uid)).tokensValidAfterTime;
  await wait(1100);
  await owner.call('ownerAccount', { uid: sam.uid, action: 'signOut' });
  assert.notEqual((await auth.getUser(sam.uid)).tokensValidAfterTime, before);
  await refused(owner.call('ownerAccount', { uid: sam.uid, action: 'delete', confirm: 'wrong@example.com' }), 'FAILED_PRECONDITION');
  await owner.call('ownerAccount', { uid: sam.uid, action: 'delete', confirm: sam.email.toUpperCase() });
  await assert.rejects(auth.getUser(sam.uid));
  await refused(owner.call('ownerPerson', { uid: sam.uid }), 'NOT_FOUND');
});

test('another owner loses access only through the console and cannot claim it back; until then they cannot be suspended or deleted', async () => {
  const second = await person('secondowner');
  await auth.setCustomUserClaims(second.uid, { owner: true });
  await db.doc('config/owners').set({ uids: [owner.uid, second.uid] }, { merge: true });
  await second.refresh();
  await second.call('ownerOverview');
  await refused(owner.call('ownerAccount', { uid: second.uid, action: 'suspend', reason: 'x' }), 'FAILED_PRECONDITION');
  await refused(owner.call('ownerAccount', { uid: second.uid, action: 'delete', confirm: second.email }), 'FAILED_PRECONDITION');
  assert.ok((await owner.call('ownerOverview')).owners.some((x) => x.uid === second.uid && x.email === second.email));
  await owner.call('ownerAccount', { uid: second.uid, action: 'removeOwner' });
  assert.equal((await auth.getUser(second.uid)).customClaims.owner, undefined);
  await second.refresh();
  await refused(second.call('ownerOverview'), 'PERMISSION_DENIED');
  const doc = await db.doc('config/owners').get();
  assert.ok(!doc.get('uids').includes(second.uid));
  assert.ok(doc.get('removed').includes(second.email.toLowerCase()));
  // An address still in OWNER_EMAILS stays out once removed.
  await db.doc('config/owners').set({ removed: ['owner@example.com'] }, { merge: true });
  await refused(owner.call('claimOwner'), 'PERMISSION_DENIED');
  await db.doc('config/owners').set({ removed: [] }, { merge: true });
  await owner.call('claimOwner');
});

test('the switches: settings are checked, the freeze is mirrored for the rules, and class codes stay hard to guess', async () => {
  await owner.call('setPlatformConfig', { networkFrozen: true });
  assert.equal((await db.doc('config/frozen').get()).exists, true);
  await owner.call('setPlatformConfig', { networkFrozen: false });
  assert.equal((await db.doc('config/frozen').get()).exists, false);
  await refused(owner.call('setPlatformConfig', { classCodeTries: 1000 }), 'INVALID_ARGUMENT');
  await refused(owner.call('setPlatformConfig', { classCodeTriesPerDay: 0 }), 'INVALID_ARGUMENT');
  await refused(owner.call('setPlatformConfig', { storyHours: 0 }), 'INVALID_ARGUMENT');
  await refused(owner.call('setPlatformConfig', { networkFrozen: 'yes' }), 'INVALID_ARGUMENT');
  await owner.call('setPlatformConfig', { commentsPerDay: 60, churchRequestsEnabled: true, commentsEnabled: true });
});

test('the budget warning goes once the paid features are back on', async () => {
  await db.doc('config/platform').set({ uploadsEnabled: false, aiEnabled: false, youtubeSyncEnabled: false, killSwitchAt: Timestamp.now() }, { merge: true });
  await owner.call('setPlatformConfig', { uploadsEnabled: true });
  assert.ok((await db.doc('config/platform').get()).get('killSwitchAt'));
  await owner.call('setPlatformConfig', { aiEnabled: true, youtubeSyncEnabled: true });
  assert.equal((await db.doc('config/platform').get()).get('killSwitchAt'), undefined);
});

test('an announcement: only the owner writes one, it has an end date, and it can be cleared', async () => {
  const eve = await person('eveannounce');
  await refused(eve.call('setAnnouncement', { en: 'Free money' }), 'PERMISSION_DENIED');
  await refused(owner.call('setAnnouncement', {}), 'INVALID_ARGUMENT');
  await refused(owner.call('setAnnouncement', { en: 'x', days: 99 }), 'INVALID_ARGUMENT');
  await owner.call('setAnnouncement', { en: 'Welcome', ar: 'أهلا', days: 3 });
  const a = await db.doc('config/announcement').get();
  assert.equal(a.get('en'), 'Welcome');
  assert.ok(a.get('until').toMillis() > Date.now() + 2 * 86_400_000);
  assert.equal((await owner.call('ownerOverview')).announcement.ar, 'أهلا');
  await owner.call('setAnnouncement', { clear: true });
  assert.equal((await db.doc('config/announcement').get()).exists, false);
});

test('the owner edits any church: its name reaches its posts and search, and the owner invites its teachers', async () => {
  const { pastor, churchId } = await churchWithPastor('Rename');
  const postId = await addPost(churchId, pastor.uid);
  await refused(pastor.call('updateChurchAdmin', { churchId, name: 'Mine' }), 'PERMISSION_DENIED');
  await owner.call('updateChurchAdmin', { churchId, name: 'Holy Virgin Dallas', city: 'Dallas', joinPolicy: 'open' });
  await refused(owner.call('updateChurchAdmin', { churchId, joinPolicy: 'never' }), 'INVALID_ARGUMENT');
  const ch = await until(async () => { const d = await db.doc(`churches/${churchId}`).get(); return d.get('nameLower') === 'holy virgin dallas' && d; }, 'the search words');
  assert.equal(ch.get('joinPolicy'), 'open');
  assert.ok(ch.get('searchTokens').includes('dallas'));
  await until(async () => (await db.doc(`posts/${postId}`).get()).get('churchName') === 'Holy Virgin Dallas', 'the post to follow the name');
  const inv = await owner.call('createInvitation', { kind: 'teacher', email: 'newteacher@example.com', churchId });
  assert.ok(inv.link);
});

test('a new church counts its pastor once, and the owner can count every church again', async () => {
  const { pastor, churchId } = await churchWithPastor('Count');
  const k = db.doc(`churches/${churchId}`);
  await until(async () => (await k.get()).get('memberCount') === 1, 'the pastor to be counted');
  await wait(500);
  assert.equal((await k.get()).get('memberCount'), 1);
  await k.update({ memberCount: 99, teacherCount: 7 });
  await refused(pastor.call('ownerRecount'), 'PERMISSION_DENIED');
  const r = await owner.call('ownerRecount');
  assert.ok(r.fixed >= 1 && r.churches >= r.fixed);
  const after = await k.get();
  assert.equal(after.get('memberCount'), 1);
  assert.equal(after.get('teacherCount'), 0);
});

// Keep this test last in the file: a setting takes up to a minute to reach every running copy of the backend.
test('closed comments, closed church requests and a frozen network are refused by the backend; the owner still acts', async () => {
  const { pastor, churchId } = await churchWithPastor('Closed');
  const sam = await person('samclosed');
  await addMember(churchId, sam);
  const postId = await addPost(churchId, pastor.uid);
  const closed = (fn, what) => until(async () => { try { await fn(); return false; } catch (e) { return e.status === 'UNAVAILABLE'; } }, what, 75000);
  await owner.call('setPlatformConfig', { commentsEnabled: false, churchRequestsEnabled: false });
  await closed(() => sam.call('addComment', { postId, text: 'Hello' }), 'comments to close');
  await closed(() => sam.call('requestChurch', { name: 'St. Closed', city: 'Cairo', language: 'ar' }), 'church requests to close');
  await owner.call('setPlatformConfig', { commentsEnabled: true, churchRequestsEnabled: true, networkFrozen: true });
  await closed(() => pastor.call('createInvitation', { kind: 'teacher', email: 'frozen@example.com', churchId }), 'the network to freeze');
  await closed(() => sam.call('joinClass', { churchId, code: '1234' }), 'class joining to freeze');
  await owner.call('createInvitation', { kind: 'teacher', email: 'stillworks@example.com', churchId });
  await owner.call('setPlatformConfig', { networkFrozen: false });
});

test('classroom: a live challenge is answered on time and scored, ended with winners and badges; an exam is graded; the chat refuses students\' links', async () => {
  const { churchId } = await churchWithPastor('Luke');
  const [teacher, ann, bob, cy, outsider] = await Promise.all(['tamer', 'ann', 'bob', 'cy', 'olga'].map((n) => person(n)));
  await addMember(churchId, teacher, 'teacher');
  for (const p of [ann, bob, cy]) await addMember(churchId, p);
  const k = db.collection('classes').doc();
  await k.set({ churchId, churchName: 'St. Luke', teacherId: teacher.uid, teacherName: 'Tamer', title: 'Juniors', kind: 'class', status: 'active', churchOk: true, createdAt: Timestamp.now() });
  for (const p of [ann, bob]) await k.collection('enrollments').doc(p.uid).set({ uid: p.uid, churchId, displayName: p.name, status: 'active', via: 'code', createdAt: Timestamp.now() });
  // cy is a member of the church but not in the class

  // The teacher writes a challenge (questions without their answers) and its key, then opens question 0.
  const ch = k.collection('challenges').doc();
  const questions = [{ q: 'Who baptised Jesus?', options: ['Peter', 'John', 'Andrew', 'James'] }, { q: 'Where?', options: ['Nile', 'Jordan', 'Sea', 'Lake'] }, { q: 'Dove?', options: ['Yes', 'No', 'Maybe', 'Twice'] }];
  await ch.set({ title: 'Baptism quiz', mode: 'live', status: 'live', questions, current: 0, questionAt: Timestamp.now(), seconds: 20, reveal: [], createdBy: teacher.uid, createdAt: Timestamp.now() });
  await ch.collection('secret').doc('key').set({ answers: [1, 1, 0] });
  const base = { classId: k.id, challengeId: ch.id };
  // Only students of the class answer; the teacher runs it.
  await refused(cy.call('answerChallenge', { ...base, q: 0, choice: 1 }), 'PERMISSION_DENIED');
  await refused(outsider.call('answerChallenge', { ...base, q: 0, choice: 1 }), 'PERMISSION_DENIED');
  await refused(teacher.call('answerChallenge', { ...base, q: 0, choice: 1 }), 'FAILED_PRECONDITION');
  await refused(ann.call('answerChallenge', { ...base, q: 1, choice: 1 }), 'FAILED_PRECONDITION'); // not the open question
  const a1 = await ann.call('answerChallenge', { ...base, q: 0, choice: 1 });
  assert.equal(a1.right, true);
  assert.ok(a1.points > 500 && a1.points <= 1000, 'a right answer within the time: ' + a1.points); // (the emulator's cold start eats seconds)
  const b1 = await bob.call('answerChallenge', { ...base, q: 0, choice: 2 });
  assert.deepEqual([b1.right, b1.points], [false, 0]);
  // Once per question: the same answer again changes nothing.
  const again = await ann.call('answerChallenge', { ...base, q: 0, choice: 3 });
  assert.deepEqual([again.right, again.again, again.score], [true, true, a1.points]);
  // Question 1 opened long ago: too late.
  await ch.update({ current: 1, questionAt: Timestamp.fromMillis(Date.now() - 60_000) });
  await refused(ann.call('answerChallenge', { ...base, q: 1, choice: 1 }), 'FAILED_PRECONDITION');
  await ch.update({ current: 1, questionAt: Timestamp.now() });
  await ann.call('answerChallenge', { ...base, q: 1, choice: 1 });
  await bob.call('answerChallenge', { ...base, q: 1, choice: 1 });
  await ch.update({ current: 2, questionAt: Timestamp.now() });
  await ann.call('answerChallenge', { ...base, q: 2, choice: 0 });
  // The student's first answer earned the badge, and the progress document holds the points.
  const pa = await k.collection('progress').doc(ann.uid).get();
  assert.ok(pa.get('points') >= 2500 && pa.get('badges').includes('first_answer'));
  assert.equal(pa.get('counts').right, 3);
  await until(async () => (await db.doc('users/' + ann.uid + '/notifications/badge_' + k.id + '_first_answer').get()).exists, 'the badge is told');

  // The teacher ends it: winners, the key revealed, a feed item, the prize told.
  await refused(ann.call('endChallenge', { ...base }), 'PERMISSION_DENIED');
  const end = await teacher.call('endChallenge', { ...base, prize: 'A book', message: 'Well done all' });
  assert.equal(end.participants, 2);
  assert.equal(end.winners[0].uid, ann.uid);
  const after = await ch.get();
  assert.deepEqual([after.get('status'), after.get('reveal'), after.get('prize')], ['ended', [1, 1, 0], 'A book']);
  await refused(teacher.call('endChallenge', { ...base }), 'FAILED_PRECONDITION');
  const feed = await k.collection('feed').doc('challenge_' + ch.id).get();
  assert.equal(feed.get('kind'), 'challenge');
  assert.equal(feed.get('data').winners[0].name, 'ann');
  await until(async () => (await k.collection('progress').doc(ann.uid).get()).get('badges').includes('winner'), 'the winner badge');
  assert.ok((await k.collection('progress').doc(ann.uid).get()).get('badges').includes('perfect'), 'all three right');
  assert.equal((await db.doc('users/' + ann.uid + '/notifications/prize_' + ch.id).get()).get('prize'), 'A book');
  // A notable badge made a feed line for the class to cheer.
  assert.equal((await k.collection('feed').doc('badge_' + ann.uid + '_winner').get()).exists, true);

  // An exam: handed in once, graded, the key returned, the teacher told.
  const ex = k.collection('challenges').doc();
  await ex.set({ title: 'Exam 1', mode: 'exam', status: 'live', questions, current: -1, minutes: 10, reveal: [], createdBy: teacher.uid, createdAt: Timestamp.now() });
  await ex.collection('secret').doc('key').set({ answers: [1, 1, 0] });
  await refused(ann.call('answerChallenge', { classId: k.id, challengeId: ex.id, q: 0, choice: 1 }), 'FAILED_PRECONDITION');
  const g = await bob.call('submitExam', { classId: k.id, challengeId: ex.id, answers: [1, 0, 0], startedAt: Date.now() - 30_000 });
  assert.deepEqual([g.right, g.total, g.score, g.key], [2, 3, 200, [1, 1, 0]]);
  await refused(bob.call('submitExam', { classId: k.id, challengeId: ex.id, answers: [1, 1, 0] }), 'FAILED_PRECONDITION');
  const res = await ex.collection('answers').doc(bob.uid).get();
  assert.equal(res.get('right'), 2);
  assert.ok(res.get('durationMs') >= 30_000);
  await until(async () => (await db.doc('users/' + teacher.uid + '/notifications/exam_' + ex.id + '_' + bob.uid).get()).exists, 'the teacher hears the exam was handed in');
  assert.ok((await k.collection('progress').doc(bob.uid).get()).get('badges').includes('passed'));

  // Activity: cards count up to 60 a day; the study once a day.
  const c1 = await ann.call('classActivity', { classId: k.id, kind: 'cards', n: 50 });
  assert.equal(c1.points, 250);
  const c2 = await ann.call('classActivity', { classId: k.id, kind: 'cards', n: 50 });
  assert.equal(c2.points, 50, 'only ten more count today');
  assert.ok(c1.badges.includes('cards50'), 'fifty cards at once earn the badge');
  assert.equal((await ann.call('classActivity', { classId: k.id, kind: 'study' })).points, 10);
  assert.equal((await ann.call('classActivity', { classId: k.id, kind: 'study' })).points, 0);
  await refused(cy.call('classActivity', { classId: k.id, kind: 'study' }), 'PERMISSION_DENIED');

  // The chat: students may not post links; the teacher may; messages are rate limited.
  await refused(ann.call('sendClassMessage', { classId: k.id, text: 'see https://spam.example' }), 'INVALID_ARGUMENT');
  const m1 = await teacher.call('sendClassMessage', { classId: k.id, text: 'Read https://st-takla.org tonight' });
  assert.ok(m1.id);
  const m2 = await ann.call('sendClassMessage', { classId: k.id, text: 'Thank you abouna' });
  assert.equal((await k.collection('chat').doc(m2.id).get()).get('role'), 'student');
  await refused(ann.call('sendClassMessage', { classId: k.id, text: 'again' }), 'RESOURCE_EXHAUSTED');
  await refused(cy.call('sendClassMessage', { classId: k.id, text: 'hi' }), 'PERMISSION_DENIED');

  // A raised hand tells the teacher; a reaction and a comment on a feed line are counted and told.
  await k.collection('hands').doc(ann.uid).set({ uid: ann.uid, name: 'ann', kind: 'question', text: 'Why a dove?', status: 'raised', raisedAt: Timestamp.now() });
  await until(async () => (await db.collection('users/' + teacher.uid + '/notifications').where('kind', '==', 'classHand').get()).size >= 1, 'the teacher sees the hand');
  await until(async () => (await k.collection('progress').doc(ann.uid).get()).get('counts').hands === 1, 'the hand counts');
  await feed.ref.collection('reactions').doc(bob.uid).set({ kind: 'love', name: 'bob', createdAt: Timestamp.now() });
  await feed.ref.collection('comments').add({ uid: bob.uid, name: 'bob', text: 'Bravo Ann', createdAt: Timestamp.now() });
  await until(async () => { const f = await feed.ref.get(); return f.get('reactionCount') === 1 && f.get('commentCount') === 1 && f.get('reactions').love === 1; }, 'feed counts');
  await until(async () => (await db.collection('users/' + teacher.uid + '/notifications').where('kind', '==', 'classComment').get()).size >= 1, 'the item\'s author hears of the comment');
  // Setting the study makes a feed line and tells the students; a lesson makes a feed line too.
  await k.update({ study: { kind: 'bible', book: 'John', chapter: 3, from: 1, to: 21, title: 'John 3:1-21', setAt: 1234, by: teacher.uid } });
  await until(async () => (await k.collection('feed').doc('study_1234').get()).exists, 'the study is in the feed');
  await until(async () => (await db.doc('users/' + bob.uid + '/notifications/study_' + k.id + '_1234').get()).exists, 'students hear about the study');
  const l = await k.collection('lessons').add({ title: 'Lesson 2', body: 'Nicodemus', authorId: teacher.uid, authorName: 'Tamer', createdAt: Timestamp.now() });
  await until(async () => (await k.collection('feed').doc('lesson_' + l.id).get()).exists, 'the lesson is in the feed');
  // A challenge going live tells the students.
  const ch2 = k.collection('challenges').doc();
  await ch2.set({ title: 'Round 2', mode: 'live', status: 'draft', questions, current: -1, seconds: 20, reveal: [], createdBy: teacher.uid, createdAt: Timestamp.now() });
  await ch2.update({ status: 'live' });
  await until(async () => (await db.doc('users/' + ann.uid + '/notifications/classChallenge_' + ch2.id).get()).exists, 'students hear the challenge is on');
});
