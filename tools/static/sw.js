// Agape Bible service worker for the static site (tools/build-static.js copies it in place of public/sw.js).
// Paths are relative to the site's folder (e.g. /bible/ on GitHub Pages). Network first, so a new version shows at once;
// the cached copy when offline. Whatever was read before (chapters, explanations, readings) stays available offline.
const VERSION = 'agape-static-v2';
const SHELL = ['./', 'styles.css', 'ios.css', 'app.js', 'speech.js', 'pages.js', 'library.js', 'library.css', 'ios.js', 'ai-key.js', 'static-api.js', 'langs.js', 'langs.css', 'dictionary.js', 'dictionary.css', 'media.js', 'media.css', 'install.js', 'desktop.js', 'desktop.css', 'fonts/fonts.css', 'fonts/scripts.css', 'manifest.webmanifest',
  'icons/holy-bible-192.png', 'icons/holy-bible-180.png', 'api/config.json', 'api/books.json', 'api/bibles.json'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  // only this site's older copies: on askholybible.com the app at /m/ keeps its own caches (m-app-*, m-data) beside these
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('agape-static-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || req.headers.has('range')) return;
  // the app for phones and tablets (/m/) is not this site: never answered from this site's cache
  if (url.pathname.startsWith('/m/') || url.pathname === '/m') return;
  const page = req.mode === 'navigate';
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: page }).then(r => r || (page ? caches.match('./') : undefined))
    .then(r => r || new Response('null', { status: 503, headers: { 'Content-Type': 'application/json' } }))));
});
