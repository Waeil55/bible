// Store screenshots from the app's web build (served by serve.js on port 8765): node shoot.js <outDir> <device> <lang> [only,names]
// The reader is seeded with a little history (a streak, bookmarks) so the screens look in use; AI answers come from the
// live helper server. EXPLAIN=verse/<Book>/<c>/<v> picks the explanation screen.
// devices: iphone (1320x2868), ipad (2064x2752), android (1080x1920)
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));
// SHOOT_BASE: another server, e.g. the built site's /m/ app (http://127.0.0.1:8799/m)
const BASE = process.env.SHOOT_BASE || 'http://localhost:8765';
const INSETS = { iphone: [62, 34], ipad: [24, 20], android: [28, 16] };
const DEVICES = {
  iphone: { width: 440, height: 956, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  ipad: { width: 1032, height: 1376, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  android: { width: 360, height: 640, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
const [outDir, device = 'iphone', lang = 'en', only] = process.argv.slice(2);
const ar = lang === 'ar';

const ASK = ar ? 'ما معنى «لأنه هكذا أحب الله العالم»؟' : 'What does John 3:16 teach about God\'s love?';
const SHOTS = [
  { name: '01-today', path: '/' },
  { name: '02-bible', path: '/bible' },
  { name: '03-explanation', path: '/' + (process.env.EXPLAIN || (ar ? 'verse/Matt/5/8' : 'verse/Ps/23/1')) },
  { name: '04-study', path: '/study/John/3/16' },
  { name: '05-ask', path: '/ask?q=' + encodeURIComponent(ASK) + '&book=John&chapter=3&verse=16', wait: 'answer' },
  { name: '06-library', path: '/library' },
  { name: '07-listen', path: '/listen' },
  { name: '08-agpeya', path: '/agpeya' },
  // Google Play shows 8 phone pictures at most: the last two are for the App Store only (frame.js leaves them out)
  { name: '09-readings', path: '/readings' },
  { name: '10-share', path: '/share?book=John&chapter=3&verse=16' },
];

function seed(lang) {
  const day = 864e5;
  const now = Date.now();
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const days = {};
  for (let i = 0; i < 12; i++) days[iso(now - i * day)] = 1 + (i % 3);
  const read = {};
  ['Gen:1', 'Gen:2', 'Gen:3', 'Ps:23', 'Ps:51', 'Matt:5', 'Matt:6', 'John:1', 'John:2', 'John:3'].forEach((k, i) => { read[k] = now - i * day; });
  return {
    'agape.prefs': { uiLang: lang, readLang: lang, exLang: lang, theme: 'classic', fontScale: 1, verseNumbers: true, author: 'malaty', geminiKey: '', cardStyle: 0 },
    'agape.history': {
      last: { book: 'John', chapter: 3 },
      chapters: [{ book: 'John', chapter: 3, t: now - 3600e3 }, { book: 'Ps', chapter: 23, t: now - day }, { book: 'Matt', chapter: 5, t: now - 2 * day }],
      readings: [{ date: iso(now), t: now - 7200e3 }],
      read,
      days,
    },
    'agape.marks': {
      'John:3:16': { bm: true, hl: 'gold', t: now - 3600e3 },
      'John:3:17': { hl: 'gold', t: now - 3600e3 },
      'Ps:23:1': { bm: true, t: now - day },
    },
    'agape.profile': { name: lang === 'ar' ? 'مينا' : 'Mina', joined: now - 40 * day },
    'agape.aiConsent': 'yes',
  };
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--hide-scrollbars', '--lang=' + (ar ? 'ar' : 'en-US'), '--autoplay-policy=no-user-gesture-required'] });
  const store = seed(lang);
  for (const s of SHOTS) {
    if (only && !only.split(',').includes(s.name)) continue;
    const page = await browser.newPage();
    await page.setViewport(DEVICES[device]);
    await page.evaluateOnNewDocument((st) => {
      if (sessionStorage.getItem('seeded')) return;
      for (const [k, v] of Object.entries(st)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      sessionStorage.setItem('seeded', '1');
    }, store);
    // the device's safe areas (the status bar / Dynamic Island and the home indicator), which a browser reports as 0
    await page.evaluateOnNewDocument(([top, bottom]) => {
      const orig = window.getComputedStyle;
      window.getComputedStyle = function (el, ...a) {
        const cs = orig.call(this, el, ...a);
        if (!el || !el.getAttribute || !/safe-area-inset/.test(el.getAttribute('style') || '')) return cs;
        return new Proxy(cs, { get: (t, k) => (k === 'paddingTop' ? top + 'px' : k === 'paddingBottom' ? bottom + 'px' : typeof t[k] === 'function' ? t[k].bind(t) : t[k]) });
      };
    }, INSETS[device]);
    // the tab labels: a browser's font is taller than the phone's, so the 10 px label box would cut it
    await page.evaluateOnNewDocument(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const st = document.createElement('style');
        st.textContent = '[role=tab] div[dir=auto] { overflow: visible !important; }';
        document.head.appendChild(st);
      });
    });
    page.on('dialog', (d) => d.accept());
    page.on('pageerror', (e) => console.log('  page error', s.name, String(e).slice(0, 200)));
    page.on('console', (m) => { if (m.type() === 'error') console.log('  console.error', s.name, m.text().slice(0, 300)); });
    await page.goto(BASE + s.path, { waitUntil: 'networkidle0', timeout: 90000 }).catch((e) => console.log('  goto', s.name, e.message));
    if (s.wait === 'answer') {
      // the answer is finished when its source buttons appear (or after two minutes)
      const t0 = Date.now();
      while (Date.now() - t0 < 150000) {
        const done = await page.evaluate(() => !/Thinking|يفكر|جارٍ/.test(document.body.innerText) && document.body.innerText.length > 600).catch(() => false);
        if (done) break;
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
    await new Promise((r) => setTimeout(r, 3500));
    const chars = await page.evaluate(() => document.body.innerText.length).catch(() => -1);
    if (chars < 40) console.log('  WARNING', s.name, 'looks empty:', chars, 'characters');
    const file = path.join(outDir, `${s.name}.png`);
    await page.screenshot({ path: file });
    console.log('  wrote', file);
    await page.close();
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
