// The offline worker of the app for phones and tablets on askholybible.com (/m/: the iOS and Android app built for the
// web). tools/app-worker.js fills in the __NAMES__ below when tools/build-pages.js builds the site.
//
// - The app itself (its page, its code, fonts and pictures: every file of the build) is kept when the worker installs,
//   so the app opens with no connection. Each build keeps its own copy. Files named by their content's hash are copied
//   from the last copy instead of downloaded again, so a new version downloads only what changed.
// - Opening the app asks the network first, so a new version shows at once. With no answer within NAV_WAIT, or none at
//   all, the kept page opens; it always matches the kept code, since both come from the same build.
// - The data files the app reads (…/api/….json on the Render site) are kept as they are opened, as the phone app keeps
//   them (lib/api.ts): files that never change are read from what is kept, files that can change from the network
//   first. They outlive new versions of the app; the oldest go once there are more than DATA_MAX.
// - Everything else passes straight through: the AI helper, accounts, recordings (range requests), other sites.
const VERSION = __VERSION__;
const BASE = __BASE__;
const FILES = __FILES__; // paths under BASE; '' is the app's page
const CHANGES = __CHANGES__; // lib/api.ts: the data files whose content can change
const NAV_WAIT = __NAV_WAIT__;
const DATA_WAIT = __DATA_WAIT__;
const DATA_MAX = 3000;
const APP = 'm-app-'; // + VERSION
const DATA = 'm-data';
const HASHED = /[.-][0-9a-f]{32}(@\dx)?\.\w+$/; // the same name is the same file

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const appCache = () => caches.open(APP + VERSION);
// keeps the worker running until p settles (a cache write that finishes after the answer was given)
const keep = (e, p) => { try { e.waitUntil(p); } catch { /* the event is over: p still runs while the worker does */ } };

// A response that came through a redirect cannot answer a page request: the same response without that mark.
async function clean(res) {
  if (!res.redirected) return res;
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await appCache();
    await Promise.all(FILES.map(async (f) => {
      const url = new URL(BASE + f, location.origin).href;
      if (HASHED.test(f)) {
        const had = await caches.match(url);
        if (had) return cache.put(url, had);
      }
      const res = await fetch(new Request(url, { cache: 'reload' }));
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      await cache.put(url, await clean(res));
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // only this app's older copies: the computer site's worker keeps its own caches on the same address
    for (const k of await caches.keys()) if (k.startsWith(APP) && k !== APP + VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  const own = url.origin === location.origin && url.pathname.startsWith(BASE);
  if (req.mode === 'navigate') {
    if (own) e.respondWith(page(req));
    return;
  }
  if (own) {
    if (url.pathname !== `${BASE}sw.js`) e.respondWith(appFile(req));
    return;
  }
  const m = /^\/api\/(.+\.json)$/.exec(url.pathname);
  if (m) e.respondWith(data(e, req, m[1]));
});

// Any screen of the app (/m/, /m/verse/John/3/16 …) is the app's page.
async function page(req) {
  const net = fetch(req);
  net.catch(() => {}); // (a failure is answered below, once it is known whether a page is kept)
  const kept = await appCache().then((c) => c.match(new URL(BASE, location.origin).href));
  if (!kept) return net;
  return Promise.race([net.then((res) => (res.status >= 500 ? kept : res), () => kept), wait(NAV_WAIT).then(() => kept)]);
}

async function appFile(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') {
    const copy = res.clone();
    appCache().then((c) => c.put(req, copy)).catch(() => {});
  }
  return res;
}

async function data(e, req, rel) {
  const cache = await caches.open(DATA);
  const kept = await cache.match(req);
  if (kept && !CHANGES.test(rel)) return kept;
  const net = fetch(req).then((res) => {
    if (res.ok && res.type !== 'opaque') {
      const copy = res.clone();
      keep(e, cache.put(req, copy).then(trimSoon, () => trim(DATA_MAX / 2)));
    }
    return res;
  });
  if (!kept) return net;
  // a file that can change: the network's answer if it comes in time, otherwise what was kept
  keep(e, net.catch(() => {}));
  return Promise.race([net.then((res) => (res.status >= 500 ? kept : res), () => kept), wait(DATA_WAIT).then(() => kept)]);
}

// The oldest data files go first (a cache lists what it holds in the order it was put there).
let trimming = null;
function trimSoon() {
  if (!trimming) trimming = wait(5000).then(() => trim(DATA_MAX)).finally(() => { trimming = null; });
  return trimming;
}
async function trim(max) {
  const cache = await caches.open(DATA);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}
