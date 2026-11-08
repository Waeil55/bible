// The offline worker of the app at /m/ (tools/static/app-sw.js, made by tools/app-worker.js), run in a pretend browser:
// the app opens with no connection, what was read before is still there, a slow network does not keep the reader
// waiting, and nothing else is answered from the cache.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

const { changesRule, workerSource, registerScript } = require('../tools/app-worker');

const ORIGIN = 'https://askholybible.com';
const API = 'https://agape-bible.onrender.com/api/';
const ENTRY = '_expo/static/js/web/entry-331b0ffa599b338e2d4f8d577b0f7959.js';
const FONT = 'assets/modules/@expo-google-fonts/amiri/400Regular/Amiri_400Regular.5801fed976868a25cb76c6969c7d46bd.ttf';
const FILES = ['', ENTRY, FONT, 'icons/icon-192.png', 'manifest.webmanifest'];
const WAIT = 40; // how long the network may take, in these tests

class Cache {
  constructor() { this.map = new Map(); }
  static key(r) { return typeof r === 'string' ? r : r.url; }
  async match(r) { const hit = this.map.get(Cache.key(r)); return hit && hit.clone(); }
  async put(r, res) { const k = Cache.key(r); this.map.delete(k); this.map.set(k, res.clone()); }
  async keys() { return [...this.map.keys()].map((url) => ({ url })); }
  async delete(r) { return this.map.delete(Cache.key(r)); }
}

/** A browser with one worker in it. net(url) answers each request: a Response, 'offline', or { slow: Response }. */
function browser({ source, net = () => 'offline', cached = {} }) {
  const store = new Map();
  const caches = {
    async open(n) { if (!store.has(n)) store.set(n, new Cache()); return store.get(n); },
    async keys() { return [...store.keys()]; },
    async delete(n) { return store.delete(n); },
    async match(r) { for (const c of store.values()) { const hit = await c.match(r); if (hit) return hit; } return undefined; },
  };
  for (const [name, entries] of Object.entries(cached)) {
    const c = new Cache();
    for (const [url, body] of Object.entries(entries)) c.map.set(url, new Response(body));
    store.set(name, c);
  }
  const asked = [];
  const handlers = {};
  // (the worker's tidy-up after 5 s must not hold the tests open)
  const later = (f, ms) => { const t = setTimeout(f, ms); if (ms >= 1000) t.unref(); return t; };
  const fetch = async (r) => {
    const url = Cache.key(r);
    asked.push({ url, cache: r.cache });
    const a = net(url);
    if (a === 'offline' || a === undefined) throw new TypeError('Failed to fetch');
    if (a.slow) return new Promise((resolve) => later(() => resolve(a.slow), WAIT * 5));
    return a;
  };
  const self = { addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
  vm.runInNewContext(source, { self, caches, fetch, location: { origin: ORIGIN }, Request, Response, URL, setTimeout: later, console });

  async function lifecycle(type) {
    let done;
    handlers[type]({ waitUntil(p) { done = p; } });
    await done;
  }
  /** What the page gets for a request: the worker's answer, or 'network' when the worker lets it pass. */
  async function request(url, { mode = 'cors', method = 'GET', headers = {} } = {}) {
    let answer = null;
    const e = { request: { url, mode, method, headers: new Headers(headers) }, respondWith(p) { answer = p; }, waitUntil() {} };
    handlers.fetch(e);
    if (!answer) return 'network';
    const res = await answer;
    return { status: res.status, body: await res.text() };
  }
  return { store, asked, lifecycle, request };
}

const basic = (body, status = 200) => Object.defineProperty(new Response(body, { status }), 'type', { value: 'basic' });
const source = (version = 'v2') => workerSource({ base: '/m/', files: FILES, version, changes: changesRule(), navWait: WAIT });
const site = (url) => (url.startsWith(`${ORIGIN}/m/`) ? basic(`file ${url.slice(ORIGIN.length)}`) : undefined);

test('the worker follows the phone app\'s rule for files that can change, and the page registers it for /m/', () => {
  const changes = Function(`return ${changesRule()}`)();
  for (const rel of ['books.json', 'bibles.json', 'katameros/ar/index.json', 'library/en/catalog.json', 'media/hymns.json']) assert.ok(changes.test(rel), rel);
  for (const rel of ['chapter/Gen/1.json', 'commentary/John/3.json', 'synaxarium/ar/1-1.json']) assert.ok(!changes.test(rel), rel);
  assert.match(registerScript('/m/'), /register\('\/m\/sw\.js', \{ scope: '\/m\/'/);
  assert.doesNotMatch(source(), /__[A-Z_]+__ *[;,]/);
});

test('installing keeps every file of the app; files named by their content come from the last copy', async () => {
  const b = browser({ source: source(), net: site, cached: { 'm-app-v1': { [`${ORIGIN}/m/${ENTRY}`]: 'old copy of the same file' } } });
  await b.lifecycle('install');
  const kept = b.store.get('m-app-v2');
  assert.deepStrictEqual([...kept.map.keys()].sort(), FILES.map((f) => `${ORIGIN}/m/${f}`).sort());
  assert.ok(!b.asked.some((a) => a.url.endsWith(ENTRY)), 'the unchanged bundle is not downloaded again');
  assert.ok(b.asked.every((a) => a.cache === 'reload'), 'past the browser\'s own cache');
  assert.strictEqual(await (await kept.match(`${ORIGIN}/m/${ENTRY}`)).text(), 'old copy of the same file');
});

test('a file that fails to download fails the install, so the last version stays in charge', async () => {
  const b = browser({ source: source(), net: (url) => (url.endsWith('icon-192.png') ? basic('gone', 404) : site(url)) });
  await assert.rejects(b.lifecycle('install'), /HTTP 404/);
});

test('a new version drops only the app\'s older copies', async () => {
  const b = browser({ source: source(), cached: { 'm-app-v1': {}, 'm-app-v2': {}, 'm-data': {}, 'agape-static-v2': {} } });
  await b.lifecycle('activate');
  assert.deepStrictEqual([...b.store.keys()].sort(), ['agape-static-v2', 'm-app-v2', 'm-data']);
});

test('the computer site\'s worker leaves the app\'s caches alone', async () => {
  const b = browser({ source: fs.readFileSync(path.join(__dirname, '..', 'tools', 'static', 'sw.js'), 'utf8'), cached: { 'agape-static-v1': {}, 'm-app-v2': {}, 'm-data': {} } });
  await b.lifecycle('activate');
  assert.deepStrictEqual([...b.store.keys()].sort(), ['m-app-v2', 'm-data']);
});

test('the app opens: from the network when it answers, the kept page with no connection or a slow one', async () => {
  const kept = { 'm-app-v2': { [`${ORIGIN}/m/`]: 'kept page' } };
  const nav = { mode: 'navigate' };
  let b = browser({ source: source(), net: () => basic('new page'), cached: kept });
  assert.deepStrictEqual(await b.request(`${ORIGIN}/m/`, nav), { status: 200, body: 'new page' });
  b = browser({ source: source(), cached: kept });
  assert.deepStrictEqual(await b.request(`${ORIGIN}/m/verse/John/3/16`, nav), { status: 200, body: 'kept page' });
  b = browser({ source: source(), net: () => ({ slow: basic('late page') }), cached: kept });
  assert.deepStrictEqual(await b.request(`${ORIGIN}/m/bible`, nav), { status: 200, body: 'kept page' });
  b = browser({ source: source(), net: () => basic('server error', 503), cached: kept });
  assert.deepStrictEqual(await b.request(`${ORIGIN}/m/`, nav), { status: 200, body: 'kept page' });
});

test('the app\'s files come from the kept copy', async () => {
  const b = browser({ source: source(), cached: { 'm-app-v2': { [`${ORIGIN}/m/${FONT}`]: 'font' } } });
  assert.deepStrictEqual(await b.request(`${ORIGIN}/m/${FONT}`), { status: 200, body: 'font' });
});

test('a chapter read once opens again with no connection; one never read does not pretend to', async () => {
  let online = true;
  const b = browser({ source: source(), net: (url) => (online ? new Response(`data ${url.slice(API.length)}`) : 'offline') });
  assert.deepStrictEqual(await b.request(`${API}chapter/Gen/1.json`), { status: 200, body: 'data chapter/Gen/1.json' });
  await new Promise((r) => setTimeout(r, 5)); // the copy is written after the answer
  online = false;
  assert.deepStrictEqual(await b.request(`${API}chapter/Gen/1.json`), { status: 200, body: 'data chapter/Gen/1.json' });
  await assert.rejects(b.request(`${API}chapter/Gen/2.json`), /Failed to fetch/);
});

test('a missing file is not kept, so the app asks again next time', async () => {
  const b = browser({ source: source(), net: () => new Response('not found', { status: 404 }) });
  assert.strictEqual((await b.request(`${API}commentary/Obad/1.json`)).status, 404);
  await new Promise((r) => setTimeout(r, 5));
  assert.strictEqual(b.store.get('m-data').map.size, 0);
});

test('a file that can change: what was kept at once, and the new one kept for next time', async () => {
  const kept = { 'm-data': { [`${API}books.json`]: 'kept books' } };
  let b = browser({ source: source(), net: () => new Response('new books'), cached: kept });
  assert.deepStrictEqual(await b.request(`${API}books.json`), { status: 200, body: 'kept books' });
  await new Promise((r) => setTimeout(r, 5));
  assert.deepStrictEqual(await b.request(`${API}books.json`), { status: 200, body: 'new books' });
  b = browser({ source: source(), cached: kept });
  assert.deepStrictEqual(await b.request(`${API}books.json`), { status: 200, body: 'kept books' });
  // a weak connection does not hold the page: what was kept answers before the network does
  b = browser({ source: source(), net: () => ({ slow: new Response('late books') }), cached: kept });
  const t0 = Date.now();
  assert.deepStrictEqual(await b.request(`${API}books.json`), { status: 200, body: 'kept books' });
  assert.ok(Date.now() - t0 < WAIT, 'answered without waiting for the network');
  // never kept: the network's answer
  b = browser({ source: source(), net: () => new Response('first books') });
  assert.deepStrictEqual(await b.request(`${API}books.json`), { status: 200, body: 'first books' });
});

test('the AI helper, accounts, recordings and the worker itself pass straight through', async () => {
  const b = browser({ source: source() });
  assert.strictEqual(await b.request('https://agape-bible-helper.onrender.com/api/ask', { method: 'POST' }), 'network');
  assert.strictEqual(await b.request('https://agape-bible-helper.onrender.com/api/ask'), 'network');
  assert.strictEqual(await b.request('https://firestore.googleapis.com/v1/projects/askholybible/databases/(default)/documents/x'), 'network');
  assert.strictEqual(await b.request('https://archive.org/download/x/john1.mp3', { headers: { range: 'bytes=0-' } }), 'network');
  assert.strictEqual(await b.request(`${ORIGIN}/m/sw.js`), 'network');
  assert.strictEqual(await b.request(`${ORIGIN}/privacy.html`), 'network');
});
