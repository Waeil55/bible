// A load check in the emulators (`npm run test:load` in firebase/): many people at the same moment, measuring
// correctness and the emulator's response times. Emulator timings are NOT production timings (one local process,
// no network); they show the code holds up under concurrency, and docs/OPERATIONS.md says what remains unmeasured.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || 'demo-askholybible';
const fnRequire = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'));
const { initializeApp } = fnRequire('firebase-admin/app');
const { getFirestore, Timestamp } = fnRequire('firebase-admin/firestore');
const { getAuth } = fnRequire('firebase-admin/auth');

const PROJECT = 'demo-askholybible';
const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9195';
const STORE = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8095';
const FUNCS = 'http://127.0.0.1:5095';
const app = initializeApp({ projectId: PROJECT }, 'load');
const db = getFirestore(app);
const auth = getAuth(app);

const pct = (xs, p) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))];
const timed = async (fn) => { const t = Date.now(); await fn(); return Date.now() - t; };
async function idp(op, body) {
  const r = await fetch(`http://${AUTH}/identitytoolkit.googleapis.com/v1/accounts:${op}?key=test`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, returnSecureToken: true }) });
  return r.json();
}
async function person(n) {
  const email = `load${n}.${Date.now()}@example.com`;
  const s = await idp('signUp', { email, password: 'secret123' });
  await auth.updateUser(s.localId, { emailVerified: true, displayName: `Reader ${n}` });
  const t = await idp('signInWithPassword', { email, password: 'secret123' });
  return { uid: s.localId, email, token: t.idToken };
}
const rest = (p, token, init = {}) => fetch(`http://${STORE}/v1/projects/${PROJECT}/databases/(default)/documents${p}`, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(init.headers || {}) } });
const report = [];

let people;
const churchId = 'loadchurch';
before(async () => {
  // accounts are made ten at a time (each starts the account trigger)
  people = [];
  for (let i = 0; i < 100; i += 10) people.push(...(await Promise.all(Array.from({ length: 10 }, (_, j) => person(i + j)))));
  await db.doc(`churches/${churchId}`).set({ name: 'Load', status: 'active', joinPolicy: 'open' });
  await Promise.all(people.map((p) => db.doc(`memberships/${churchId}_${p.uid}`).set({ churchId, uid: p.uid, role: 'member', status: 'active' })));
  for (let i = 0; i < 30; i++) {
    await db.collection('posts').add({ churchId, authorId: 'x', kind: 'post', visibility: i % 2 ? 'public' : 'members', text: `post ${i}`, status: 'visible', churchOk: true, createdAt: Timestamp.fromMillis(Date.now() - i * 1000) });
  }
});

test('100 people react to one post at the same moment: the total is exact', async () => {
  const post = await db.collection('posts').add({ churchId, authorId: 'x', kind: 'post', visibility: 'members', text: 'react', status: 'visible', churchOk: true, createdAt: Timestamp.now() });
  const kinds = ['amen', 'pray', 'heart', 'like'];
  const times = await Promise.all(people.map((p, i) => timed(async () => {
    const r = await rest(`/posts/${post.id}/reactions/${p.uid}`, p.token, { method: 'PATCH', body: JSON.stringify({ fields: { kind: { stringValue: kinds[i % 4] } } }) });
    assert.ok(r.ok, await r.text());
  })));
  const end = Date.now() + 60000;
  let doc;
  do { doc = (await post.get()).data(); if (doc.reactionCount === 100) break; await new Promise((r) => setTimeout(r, 300)); } while (Date.now() < end);
  assert.equal(doc.reactionCount, 100);
  assert.equal(Object.values(doc.reactions).reduce((a, b) => a + b, 0), 100);
  report.push(`100 simultaneous reactions: p50 ${pct(times, 50)} ms, p95 ${pct(times, 95)} ms; counters exact`);
});

test('50 readers load the church feed at the same moment (with the rules checking each)', async () => {
  const body = JSON.stringify({ structuredQuery: {
    from: [{ collectionId: 'posts' }],
    where: { compositeFilter: { op: 'AND', filters: [
      { fieldFilter: { field: { fieldPath: 'churchId' }, op: 'EQUAL', value: { stringValue: churchId } } },
      { fieldFilter: { field: { fieldPath: 'churchOk' }, op: 'EQUAL', value: { booleanValue: true } } },
      { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'visible' } } },
      { fieldFilter: { field: { fieldPath: 'visibility' }, op: 'IN', value: { arrayValue: { values: [{ stringValue: 'public' }, { stringValue: 'members' }] } } } },
    ] } },
    orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }], limit: 15,
  } });
  const times = await Promise.all(people.slice(0, 50).map((p) => timed(async () => {
    const r = await fetch(`http://${STORE}/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.token}` }, body });
    const rows = (await r.json()).filter((x) => x.document);
    assert.equal(rows.length, 15);
  })));
  report.push(`50 simultaneous feed loads (15 posts each): p50 ${pct(times, 50)} ms, p95 ${pct(times, 95)} ms`);
});

test('one invitation, 10 simultaneous redemptions: exactly one church is created', async () => {
  const owner = await idp('signUp', { email: `owner.load.${Date.now()}@example.com`, password: 'secret123' });
  await auth.setCustomUserClaims(owner.localId, { owner: true });
  await auth.updateUser(owner.localId, { emailVerified: true });
  const ownerTok = (await idp('signInWithPassword', { email: (await auth.getUser(owner.localId)).email, password: 'secret123' })).idToken;
  const target = people[0];
  const call = (fn, data, token) => fetch(`${FUNCS}/${PROJECT}/us-central1/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ data }) }).then((r) => r.json());
  const inv = (await call('createInvitation', { kind: 'pastor', email: target.email }, ownerTok)).result;
  const q = Object.fromEntries(new URLSearchParams(inv.link.split('#')[1]));
  const t0 = Date.now();
  const results = await Promise.all(Array.from({ length: 10 }, (_, i) => call('redeemInvitation', { id: q.i, token: q.t, church: { name: `Race ${i}` } }, target.token)));
  assert.equal(results.filter((r) => r.result).length, 1);
  assert.equal((await db.collection('churches').where('pastorUid', '==', target.uid).get()).size, 1);
  report.push(`10 simultaneous redemptions of one invitation: 1 succeeded, 9 refused, ${Date.now() - t0} ms in all`);
});

test('summary', () => {
  console.log(`\nLOAD (emulator, ${new Date().toISOString()}):\n  ${report.join('\n  ')}\n`);
});
