// Static build of the app for GitHub Pages (or any static host): node tools/build-static.js [outDir]
// Writes the public/ files plus the answers of the read-only /api/* routes as JSON files under <outDir>/api/,
// and tools/static/static-api.js (with the lib modules it runs in the browser), which answers the app's /api/* calls
// from those files when there is no server. The local server (server.js) is not changed by any of this.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'dist'));
const bible = require('../lib/bible');
const commentary = require('../lib/commentary');
const pages = require('../lib/pages');
const coptic = require('../lib/coptic');

let files = 0, bytes = 0;
function writeJson(rel, obj) {
  const f = path.join(OUT, 'api', rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const s = JSON.stringify(obj);
  fs.writeFileSync(f, s); files++; bytes += Buffer.byteLength(s);
}
function copyDir(from, to, skip = () => false) {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (skip(e.name)) continue;
    if (e.isDirectory()) copyDir(a, b, skip); else fs.copyFileSync(a, b);
  }
}
const step = (s) => console.log(`${s}  (${files} files, ${(bytes / 1048576).toFixed(1)} MB so far)`);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// ---------- the app's own files ----------
copyDir(path.join(ROOT, 'public'), OUT, (n) => n === 'sw.js');
copyDir(path.join(ROOT, 'assets'), path.join(OUT, 'assets'));
// the shim loads before the app's scripts
const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const firstScript = html.search(/<script\b/);
if (firstScript < 0) throw new Error('index.html: no <script> to put the static shim before');
// MOBILE_APP (e.g. /m/): where this host serves the app for phones and tablets (askholybible.com: tools/build-pages.js
// builds it from mobile/, the iOS and Android app). This site is then for computers only: a phone, a tablet, or a window
// narrower than a computer's goes there before anything of this site loads (?desktop=1 stays).
const mobileApp = process.env.MOBILE_APP || '';
if (mobileApp && !/^\/[\w/-]*\/$/.test(mobileApp)) throw new Error('MOBILE_APP must be a path like /m/');
const toApp = mobileApp ? `<script>
(function () {
  try {
    var ua = navigator.userAgent;
    var phone = /iPhone|iPad|iPod|Android|Mobile|Silk|Kindle/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
    if ((phone || window.innerWidth < 1024) && !/[?&]desktop=1/.test(location.search)) location.replace(${JSON.stringify(mobileApp)});
  } catch (e) { /* stay */ }
})();
</script>
` : '';
const withShim = html.slice(0, firstScript) + '<script src="static-api.js"></script>\n' + html.slice(firstScript);
const charset = '<meta charset="utf-8">', at = withShim.indexOf(charset);
if (toApp && at < 0) throw new Error('index.html: no <meta charset="utf-8"> to put the phone redirect after');
fs.writeFileSync(path.join(OUT, 'index.html'), toApp ? withShim.slice(0, at + charset.length) + '\n' + toApp.trimEnd() + withShim.slice(at + charset.length) : withShim);
// installable from a sub-folder (https://<user>.github.io/<repo>/)
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'manifest.webmanifest'), 'utf8'));
man.start_url = './'; man.scope = './';
// the app's identity is the site's folder, as browsers already know it (an id is resolved against the origin, not the manifest)
man.id = process.env.STATIC_BASE || '/bible/';
fs.writeFileSync(path.join(OUT, 'manifest.webmanifest'), JSON.stringify(man, null, 2));
// a new cache name per build, so an update replaces what the old one kept
fs.writeFileSync(path.join(OUT, 'sw.js'), fs.readFileSync(path.join(__dirname, 'static', 'sw.js'), 'utf8').replace("'agape-static-v1'", `'agape-static-${Date.now().toString(36)}'`));
fs.writeFileSync(path.join(OUT, '.nojekyll'), ''); // serve every file as it is

// The browser shim plus the lib modules it runs in the browser (verbatim; bible / commentary / fs are its own stand-ins).
const LIB = ['coptic', 'refs', 'verses', 'question', 'answer', 'cite-check', 'builtin', 'search', 'providers', 'ai'];
// search.js keeps its index in module variables: these lines (inside its module) let the shim hand it the index.
const EXTRA = { search: 'module.exports.__setIndex = (x) => { index = x; lastCheck = Date.now(); }; module.exports.__queryTerms = queryTerms;' };
const mods = LIB.map(n => `'./${n}': function (module, exports, require, __dirname, process) {\n${fs.readFileSync(path.join(ROOT, 'lib', n + '.js'), 'utf8')}\n${EXTRA[n] || ''}\n}`).join(',\n');
const shim = fs.readFileSync(path.join(__dirname, 'static', 'static-api.js'), 'utf8');
// (a function, so "$`" or "$'" in the modules' code is not read as a replacement pattern)
// the online helper server's address (helper/url.txt, or HELPER_URL): the Bible Helper's AI answers come from there
let helperUrl = process.env.HELPER_URL || '';
try { helperUrl = helperUrl || fs.readFileSync(path.join(ROOT, 'helper', 'url.txt'), 'utf8'); } catch { /* none yet */ }
helperUrl = helperUrl.trim().replace(/\/+$/, '');
// (http only for a helper on this computer, while testing)
if (helperUrl && !/^(https:\/\/[^\s'"\\]+|http:\/\/localhost(:\d+)?)$/.test(helperUrl)) throw new Error(`helper/url.txt must be one https:// address, not "${helperUrl}"`);
fs.writeFileSync(path.join(OUT, 'static-api.js'), shim.replace('/*__LIB_MODULES__*/', () => mods).replace("/*__HELPER_URL__*/''", () => JSON.stringify(helperUrl)));
step('app files');
// SITE_ONLY: the site's own files only (index.html with the shim, static-api.js, sw.js); its data files are served
// from elsewhere (askholybible.com on Cloudflare Pages: functions/api/[[path]].js fetches them from the Render site)
if (process.env.SITE_ONLY) { console.log(`site only: ${OUT}`); process.exit(0); }

// ---------- books, config ----------
writeJson('books.json', bible.publicBooks());
const bg = fs.existsSync(path.join(ROOT, 'assets')) ? fs.readdirSync(path.join(ROOT, 'assets')).find(f => /^background\.(jpe?g|png|webp)$/i.test(f)) : null;
writeJson('config.json', { background: bg ? `assets/${bg}` : null, engine: { engine: 'builtin', id: 'builtin', label: '' }, authors: commentary.AUTHORS, static: true });

// ---------- chapters (Arabic + English text) and the text for searching the Bible ----------
const text = { ar: [], en: [] };
for (const b of bible.books) {
  const avail = commentary.available(b.id);
  const ar = [], en = [];
  for (let c = 1; c <= b.chapters; c++) {
    const ch = bible.getChapter(b.id, c); if (!ch) continue;
    ch.commentaryChapters = avail;
    writeJson(`chapter/${b.id}/${c}.json`, ch);
    ar.push(ch.verses.map(v => v.ar || '')); en.push(ch.verses.map(v => v.en || ''));
  }
  text.ar.push([b.id, b.testament, ar]); text.en.push([b.id, b.testament, en]);
}
writeJson('bible-text/ar.json', text.ar);
writeJson('bible-text/en.json', text.en);
step('chapters');

// ---------- the Bible in the other languages: the list, and one file per book (read for the chapter shown, and for searching) ----------
const languages = require('../lib/languages');
writeJson('bibles.json', languages.list().map(l => ({ ...l, audio: pages.audioCount(l.code) })));
for (const l of languages.list()) {
  if (l.code === 'ar' || l.code === 'en') continue;
  for (const id of l.books) { const b = languages.book(l.code, id); if (b) writeJson(`text/${l.code}/${id}.json`, b); }
}
step('other languages');

// ---------- commentary: one file per book chapter with every pastor, both languages, and the verse index ----------
// The shim makes /api/commentary and /api/verse from it (the same answers as lib/commentary.js and lib/verses.js).
const pick = (rec, extra) => rec && { html: rec.html, chars: (rec.text || '').length, verseIndex: rec.verseIndex || null, ...extra(rec) };
for (const b of bible.books) {
  const chapters = new Set();
  for (const lang of ['ar', 'en']) for (const a of Object.keys(commentary.AUTHORS)) {
    const dir = path.join(ROOT, 'data', 'commentary', lang, a, b.id);
    if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (/^\d+\.json$/.test(f)) chapters.add(Number(f.slice(0, -5)));
  }
  for (const c of chapters) {
    const authors = {};
    for (const a of Object.keys(commentary.AUTHORS)) {
      const ar = commentary.read('ar', a, b.id, c), en = commentary.read('en', a, b.id, c);
      if (!ar && !en) continue;
      authors[a] = {
        ar: pick(ar, r => ({ source: r.source })),
        en: pick(en, r => ({ source: r.source, sourceName: r.sourceName, translator: r.translator, range: r.range || null })),
      };
    }
    if (Object.keys(authors).length) writeJson(`commentary/${b.id}/${c}.json`, authors);
  }
}
step('commentary');

// ---------- the explanations' search index, cut into shards by term (the shim fetches only the shards it needs) ----------
const search = require('../lib/search');
const ix = search.load();
const SHARDS = 512;
const shardOf = (t) => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h % SHARDS; };
const shards = Array.from({ length: SHARDS }, () => ({}));
for (const [t, post] of Object.entries(ix.postings)) shards[shardOf(t)][t] = post;
shards.forEach((s, i) => writeJson(`search/t/${i}.json`, s));
writeJson('search/docs.json', { version: ix.version, shards: SHARDS, docs: ix.docs, fingerprint: ix.fingerprint, builtAt: ix.builtAt });
step('search index');

// ---------- recordings: where each chapter / Agpeya hour is, and the measured timings ----------
for (const lang of pages.audioLangs()) {
  for (const b of bible.books) for (let c = 1; c <= b.chapters; c++) {
    const a = pages.chapterAudio(lang, b.id, c);
    // an Arabic or English chapter without a recording (e.g. one LibriVox's reader skipped) is written as null: Render
    // keeps serving files an earlier build made, so leaving it out would keep playing another chapter's audio
    if (a) writeJson(`audio/${lang}/${b.id}/${c}.json`, a);
    else if (lang === 'ar' || lang === 'en') writeJson(`audio/${lang}/${b.id}/${c}.json`, null);
  }
}
const TIM = path.join(ROOT, 'data', 'timings');
if (fs.existsSync(TIM)) for (const kind of fs.readdirSync(TIM)) for (const lang of fs.readdirSync(path.join(TIM, kind))) {
  const dir = path.join(TIM, kind, lang); if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.json')) { const t = pages.getTiming(kind, lang, f.slice(0, -5)); if (t) writeJson(`timing/${kind}/${lang}/${f}`, t); }
}
step('recordings');

// ---------- Agpeya ----------
for (const lang of ['ar', 'en']) {
  const list = pages.agpeyaIndex(lang);
  writeJson(`agpeya/${lang}.json`, list);
  for (const h of list) {
    writeJson(`agpeya/${lang}/${h.id}.json`, pages.agpeyaHour(lang, h.id));
    const a = pages.agpeyaAudio(lang, h.id);
    if (a) writeJson(`agpeya-audio/${lang}/${h.id}.json`, a);
  }
}
step('agpeya');

// ---------- hymns and sermons: the catalogue (the recordings stream from their own sites) ----------
const media = require('../lib/media');
for (const lang of ['ar', 'en']) {
  writeJson(`media/${lang}.json`, media.index(lang));
  for (const id of Object.keys(media.load().albums)) writeJson(`media/${lang}/${id}.json`, media.album(lang, id));
}
step('media');

// ---------- daily readings (Katameros): every downloaded date, and for other dates which downloaded day has the same Coptic day ----------
for (const lang of ['ar', 'en']) {
  const db = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'katameros', `${lang}.json`), 'utf8'));
  const dates = Object.keys(db.days).sort();
  const days = {};
  for (const d of dates) {
    writeJson(`katameros/${lang}/${d}.json`, pages.readings(lang, d));
    const day = db.days[d];
    days[d] = { key: coptic.key(day.coptic), r: day.items.some(i => i.k === 'r') ? 1 : 0 };
  }
  writeJson(`katameros/${lang}/index.json`, { range: dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null, days });
}
step('katameros');

// ---------- Synaxarium: one file per Coptic day ----------
for (const lang of ['ar', 'en']) {
  const db = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'synaxarium', `${lang}.json`), 'utf8'));
  for (const [k, s] of Object.entries(db.days)) writeJson(`synaxarium/${lang}/${k}.json`, { heading: s.heading || '', intro: s.intro || '', saints: s.saints || [] });
}
step('synaxarium');

// ---------- Bible dictionary: the index per language, and one file per entry ----------
const dictionary = require('../lib/dictionary');
for (const lang of dictionary.LANGS) {
  const ix = dictionary.index(lang); if (!ix) continue;
  writeJson(`dictionary/${lang}.json`, JSON.parse(ix));
  for (const f of dictionary.shardFiles(lang)) {
    for (const [id, e] of Object.entries(JSON.parse(fs.readFileSync(path.join(dictionary.DIR, lang, 'e', f), 'utf8')))) writeJson(`dictionary/${lang}/${id}.json`, { id, ...e });
  }
  // the word index of the entries' text, for the Bible Helper (lib/answer.js reads it in shards)
  const tx = dictionary.textIndex(lang);
  writeJson(`dictionary-index/${lang}/meta.json`, tx.meta);
  tx.shards.forEach((s, i) => writeJson(`dictionary-index/${lang}/${i}.json`, s));
}
step('dictionary');
// ---------- the church books Library: catalogue, books, one file per chapter, and the word index's shards ----------
const library = require('../lib/library');
for (const lang of ['ar', 'en']) {
  const cat = library.catalog(lang);
  writeJson(`library/${lang}/catalog.json`, cat);
  for (const id of Object.keys(cat.books)) {
    const b = library.book(lang, id); if (!b) continue;
    writeJson(`library/${lang}/${id}/book.json`, b);
    for (let n = 1; n <= b.ch.length; n++) { const c = library.chapter(lang, id, n); if (c) writeJson(`library/${lang}/${id}/${n}.json`, c); }
  }
  const ix = library.index(lang);
  writeJson(`library/${lang}/index/meta.json`, ix.meta);
  ix.shards.forEach((s, i) => writeJson(`library/${lang}/index/${i}.json`, s));
}
step('library');

// ---------- the Bible study data: cross-references, Hebrew and Greek words, topics (tools/build-study.js) ----------
// under api/, as every other data file: the app asks for <data host>/api/study/...
copyDir(path.join(ROOT, 'data', 'study'), path.join(OUT, 'api', 'study'));
step('study');

// the site's total, and the biggest files (GitHub Pages: 1 GB per site, 100 MB per file)
let total = 0, big = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { const s = fs.statSync(p).size; total += s; big.push([s, p]); } } })(OUT);
big.sort((a, b) => b[0] - a[0]);
console.log(`\nwrote ${OUT}: ${(total / 1048576).toFixed(1)} MB`);
for (const [s, p] of big.slice(0, 5)) console.log(`  ${(s / 1048576).toFixed(1)} MB  ${path.relative(OUT, p)}`);
if (total > 1000 * 1048576) { console.error('the site is over GitHub Pages\' 1 GB limit'); process.exitCode = 1; }
if (big.length && big[0][0] > 95 * 1048576) { console.error('a file is near GitHub\'s 100 MB limit'); process.exitCode = 1; }
