// Agape Bible service worker: the app opens offline, and whatever was read before stays available offline.
// Everything from the app's own server: network first (so an update shows at once), the cached copy when offline.
// Recordings (other sites) and questions to the helper (POST) are not cached.
const VERSION = 'agape-v4';
const SHELL = ['/', '/styles.css', '/ios.css', '/app.js', '/speech.js', '/pages.js', '/library.js', '/library.css', '/ios.js', '/home.js', '/langs.js', '/langs.css', '/dictionary.js', '/dictionary.css', '/media.js', '/media.css', '/install.js', '/desktop.js', '/desktop.css', '/fonts/fonts.css', '/fonts/scripts.css', '/manifest.webmanifest', '/icons/holy-bible-192.png', '/icons/holy-bible-180.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || req.headers.has('range')) return;
  if (url.pathname.startsWith('/api/')) {
    e.respondWith(fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req).then(r => r || new Response('null', { headers: { 'Content-Type': 'application/json' } }))));
    return;
  }
  e.respondWith(fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; })
    .catch(() => caches.match(req, { ignoreSearch: url.pathname === '/' })));
});
