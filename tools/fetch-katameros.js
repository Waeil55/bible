// Downloads the Coptic daily readings (the Katameros) and the Synaxarium, in Arabic and English, from st-takla.org
// (https://st-takla.org/zJ/index.php/ar-readings-katamares: one page per civil date and language holds the day's
// readings and that Coptic day's Synaxarium). No AI involved. Stores:
//   data/katameros/<lang>.json   { days: { 'YYYY-MM-DD': { coptic, title, items } }, passages: { id: [[chapter, verse, text], ...] } }
//   data/synaxarium/<lang>.json  { days: { '<copticMonth>-<copticDay>': { heading, intro, saints: [{ title, paras, end }] } } }
// Usage:
//   node tools/fetch-katameros.js                       # the current Coptic year and the next one
//   node tools/fetch-katameros.js --from=2026-09-11 --to=2027-09-11
//   node tools/fetch-katameros.js --cache=DIR           # keep/reuse the downloaded pages
//   node tools/fetch-katameros.js --force               # download days that are already stored
// Days already stored are skipped, so it can be re-run to extend the range.
const fs = require('fs');
const path = require('path');
const { fetchPage } = require('./crawl-commentary');
const coptic = require('../lib/coptic');
const bible = require('../lib/bible');
const { AR_ABBR, EN_ABBR } = require('../lib/refs');

const ROOT = path.join(__dirname, '..');
const OUT_K = path.join(ROOT, 'data', 'katameros');
const OUT_S = path.join(ROOT, 'data', 'synaxarium');
const BASE = 'https://st-takla.org/zJ/index.php/ar-readings-katamares';
const pageUrl = (lang, g) => `${BASE}?view=reading-${lang === 'ar' ? 'arabic' : 'english'}&iday=${g.d}&imonth=${g.m}&iyear=${g.y}&dbl=${lang}`;

const args = process.argv.slice(2);
const opt = (k) => (args.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1];
const FORCE = args.includes('--force');
const CACHE = opt('cache');
const CONCURRENCY = 4;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- book names as the site writes them ----------
const normName = (s) => s.toLowerCase().replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/^سفر\s+/, '').replace(/^ال/, '').replace(/\s+ال/g, ' ').replace(/\./g, '').replace(/(\d)\s*/, '$1 ').replace(/\s+/g, ' ').trim();
const BOOK_BY_NAME = {};
for (const b of bible.books) {
  for (const n of [b.ar, b.en, ...(AR_ABBR[b.id] || []), ...(EN_ABBR[b.id] || [])]) BOOK_BY_NAME[normName(n)] = b.id;
}
// spellings used by the Katameros pages that are not among the reader's abbreviations
Object.assign(BOOK_BY_NAME, Object.fromEntries(Object.entries({
  'مزامير': 'Ps', 'اعمال': 'Acts', 'كورنثوس 1': '1Cor', 'كورنثوس 2': '2Cor', 'تسالونيكي 1': '1Thess', 'تسالونيكي 2': '2Thess',
  'تيموثاوس 1': '1Tim', 'تيموثاوس 2': '2Tim', 'بطرس 1': '1Pet', 'بطرس 2': '2Pet', 'يوحنا 1': '1John', 'يوحنا 2': '2John', 'يوحنا 3': '3John',
  'ملوك 1': '1Kgs', 'ملوك 2': '2Kgs', 'صموئيل 1': '1Sam', 'صموئيل 2': '2Sam', 'اخبار 1': '1Chr', 'اخبار 2': '2Chr',
  '1 ملوك': '1Kgs', '2 ملوك': '2Kgs', '1 صموئيل': '1Sam', '2 صموئيل': '2Sam', '1 اخبار': '1Chr', '2 اخبار': '2Chr',
  '1 كورنثوس': '1Cor', '2 كورنثوس': '2Cor', '1 تسالونيكي': '1Thess', '2 تسالونيكي': '2Thess', '1 تيموثاوس': '1Tim', '2 تيموثاوس': '2Tim',
  '1 بطرس': '1Pet', '2 بطرس': '2Pet', '1 يوحنا': '1John', '2 يوحنا': '2John', '3 يوحنا': '3John', 'اشعياء': 'Isa', 'ارميا': 'Jer',
  'حكمه': 'Wis', 'حكمه سليمان': 'Wis', 'يشوع بن سيراخ': 'Sir', 'سيراخ': 'Sir', 'نشيد الانشاد': 'Song', 'مراثي ارميا': 'Lam',
  'song of solomon': 'Song', 'wisdom': 'Wis', 'wisdom of solomon': 'Wis', 'sirach': 'Sir', 'ecclesiasticus': 'Sir', 'psalm': 'Ps',
  '1 kings': '1Kgs', '2 kings': '2Kgs', '1 samuel': '1Sam', '2 samuel': '2Sam', '1 chronicles': '1Chr', '2 chronicles': '2Chr',
}).map(([k, v]) => [normName(k), v])));
const unknownBooks = new Set();
function bookIdOf(name) {
  const n = normName(name);
  const id = BOOK_BY_NAME[n] || BOOK_BY_NAME[n.replace(/^(\d) (.+)$/, '$2 $1')] || BOOK_BY_NAME[n.replace(/^(.+) (\d)$/, '$2 $1')];
  if (!id) unknownBooks.add(name);
  return id || null;
}

// ---------- page parsing ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', uarr: '↑', hellip: '…', ndash: '–', mdash: '—' };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e.toLowerCase()] ?? all));
const text = (h) => decode(h.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t\r ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n+/g, '\n').trim();
const oneLine = (s) => s.replace(/\s*\n\s*/g, ' ').trim();

// The article as a list of blocks: paragraphs (with their style), verse lists, and the "top of page" separators.
function blocks(html) {
  let i = html.indexOf('name="new_time"'); if (i < 0) return null;
  i = html.indexOf('</form>', i); if (i < 0) return null;
  html = html.slice(i);
  const end = html.search(/view=acknow/); if (end > 0) html = html.slice(0, end);
  const out = [];
  const re = /<p\b([^>]*)>([\s\S]*?)<\/p>|<div dir="(?:rtl|ltr)"[^>]*>((?:(?!<\/div>)[\s\S])*?<table>[\s\S]*?)<\/div>/g;
  for (const m of html.matchAll(re)) {
    if (m[3] !== undefined) {
      const verses = []; let ch = null;
      for (const x of decode(m[3]).matchAll(/<p>\s*(?:الفصل|Chapter)\s*(\d+)|<sup>(\d+)<\/sup>\s*<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/g)) {
        if (x[1]) ch = Number(x[1]); else verses.push([ch, Number(x[2]), oneLine(text(x[3]))]);
      }
      out.push({ k: 'verses', verses });
    } else {
      const a = m[1]; const t = text(m[2]);
      if (!t) continue;
      if (/^↑/.test(t)) { out.push({ k: 'top' }); continue; } // the "top of page" link ending each section
      out.push({ k: 'p', t: oneLine(t), size: Number((a.match(/font-size:\s*(\d+)/) || [])[1] || 0), red: /color:\s*#8b0000/i.test(a), center: /text-align:\s*center/.test(a), italic: /italic/.test(a) });
    }
  }
  return out;
}

const isSynaxHead = (b) => b.k === 'p' && /^(السنكسار|Synaxarium)$/.test(b.t.trim());
// Readings page -> { title, items, synax }
function parseDay(html, lang) {
  const bl = blocks(html); if (!bl) return null;
  const big = lang === 'ar' ? 28 : 20, mid = lang === 'ar' ? 24 : 18;
  let title = ''; const items = []; let synax = null;
  for (let i = 0; i < bl.length; i++) {
    const b = bl[i];
    if (b.k === 'top') continue;
    if (isSynaxHead(b)) { const j = bl.findIndex((x, k) => k > i && x.k === 'top'); synax = parseSynax(bl.slice(i + 1, j < 0 ? bl.length : j)); i = j < 0 ? bl.length : j; continue; }
    if (b.k === 'verses') continue; // consumed with its reference below
    if (!title) { title = oneLine(b.t); continue; }
    const next = bl[i + 1];
    if (next && next.k === 'verses') {
      const ref = oneLine(b.t); const name = (ref.match(/^(.+?)\s+\d+\s*:/) || [])[1];
      const book = name ? bookIdOf(name) : null;
      const v0 = next.verses[0] || [];
      items.push({ k: 'r', ref, book, c: v0[0] || null, v: v0[1] || null, verses: next.verses });
      i++; continue;
    }
    if (b.red && (b.center || (!b.italic && b.size >= mid))) items.push({ k: 'h', l: b.center && b.size >= big ? 1 : 2, t: oneLine(b.t) });
    else if (!(b.red && (b.t.match(/\d+\s*:\s*\d+/g) || []).length >= 2 && !/[.،؛]/.test(b.t))) items.push({ k: b.red ? 'n' : 'p', t: b.t }); // (a red line listing the references that follow is left out)
  }
  return { title, items, synax };
}
// Synaxarium section blocks -> { heading, intro, saints: [{ title, paras, end }] }
function parseSynax(bl) {
  const s = { heading: '', intro: '', saints: [] };
  for (const b of bl) {
    if (b.k !== 'p') continue;
    const cur = s.saints[s.saints.length - 1];
    if (b.size >= 24 && b.red) s.saints.push({ title: oneLine(b.t), paras: [], end: '' });
    else if (!cur) { if (b.red && !s.intro) s.intro = b.t; else if (!s.heading) s.heading = oneLine(b.t).replace(/^\d+\s*-\s*/, ''); else s.intro += '\n' + b.t; }
    else if (b.red || /^(صلاته|صلاتها|صلاتهم|صلاة|بركته|بركتها|بركتهم|شفاعته|شفاعتها|شفاعتهم|ولربنا|ولإلهنا|May (his|her|their|His) )/.test(b.t) && b.t.length < 160) cur.end = (cur.end ? cur.end + '\n' : '') + b.t;
    else cur.paras.push(b.t.replace(/^\s+/, ''));
  }
  return s.saints.length || s.heading ? s : null;
}

// When the Arabic page lists only the hours (Holy Week), the Arabic day is built from the English page's references
// with the reader's own Arabic (Van Dyke) text and the Arabic page's own headings. Nothing English is copied.
function arabicFromRefs(ar, en) {
  if (ar.items.some(x => x.k === 'r') || !en.items.some(x => x.k === 'r')) return ar;
  // the Arabic page's headings (and its "verse of the day" line) stand for the English headings, in the same order
  const arHeads = ar.items.filter(x => x.k === 'h' || /^آية اليوم/.test(x.t));
  const enHeads = en.items.filter(x => x.k === 'h');
  const paired = arHeads.length === enHeads.length;
  const items = []; let h = 0;
  for (const x of en.items) {
    if (x.k === 'h') { if (paired) items.push({ k: 'h', l: 2, t: arHeads[h].t }); h++; continue; }
    if (x.k !== 'r' || !x.book) continue;
    const bk = bible.getBook(x.book);
    const verses = []; const cache = {};
    for (const [c, v] of x.verses) { const ch = cache[c] || (cache[c] = bible.getChapter(x.book, c)); const vs = ch && ch.verses[v - 1]; if (vs && vs.ar) verses.push([c, v, vs.ar.replace(/‎/g, '')]); }
    if (!verses.length) continue;
    const ref = `${bk.ar} ${x.ref.replace(/^.+?\s+(\d+\s*:)/, '$1')}`;
    items.push({ k: 'r', ref, book: x.book, c: x.c, v: x.v, verses, own: true });
  }
  // the Arabic page's other lines (the day's theme, the verse of the day heading) come first
  const lead = ar.items.filter(x => !(paired ? arHeads.includes(x) : x.k === 'h'));
  return { ...ar, items: [...lead, ...items] };
}

// ---------- passages are shared between days (most readings recur every year) ----------
function store(db, day) {
  for (const x of day.items) {
    if (x.k !== 'r') continue;
    const id = (x.book || 'x') + ':' + x.verses.map(v => v[0] + '.' + v[1]).join(',');
    const prev = db.passages[id];
    if (!prev) db.passages[id] = x.verses;
    else if (JSON.stringify(prev) !== JSON.stringify(x.verses)) { let k = 2; while (db.passages[id + '#' + k] && JSON.stringify(db.passages[id + '#' + k]) !== JSON.stringify(x.verses)) k++; db.passages[id + '#' + k] = x.verses; x.p = id + '#' + k; delete x.verses; continue; }
    x.p = id; delete x.verses;
  }
}

async function getPage(lang, g) {
  const f = CACHE && path.join(CACHE, `${lang}-${coptic.iso(g)}.html`);
  if (f && fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  const html = await fetchPage(pageUrl(lang, g));
  if (f && html) fs.writeFileSync(f, html);
  await sleep(150);
  return html;
}

function readJson(f, d) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } }

(async () => {
  const today = new Date(); const t = { y: today.getFullYear(), m: today.getMonth() + 1, d: today.getDate() };
  const cy = coptic.toCoptic(t).y;
  const from = coptic.parseIso(opt('from')) || coptic.fromCoptic({ y: cy, m: 1, d: 1 });
  const to = coptic.parseIso(opt('to')) || coptic.fromCoptic({ y: cy + 1, m: 13, d: coptic.monthDays(cy + 1, 13) });
  if (CACHE) fs.mkdirSync(CACHE, { recursive: true });
  fs.mkdirSync(OUT_K, { recursive: true }); fs.mkdirSync(OUT_S, { recursive: true });
  const kat = {}, syn = {};
  for (const lang of ['ar', 'en']) {
    kat[lang] = readJson(path.join(OUT_K, `${lang}.json`), null) || { lang, days: {}, passages: {} };
    syn[lang] = readJson(path.join(OUT_S, `${lang}.json`), null) || { lang, days: {} };
  }
  const dates = [];
  for (let g = from, n = 0; coptic.gregToJdn(g.y, g.m, g.d) <= coptic.gregToJdn(to.y, to.m, to.d) && n < 3000; g = coptic.addDays(g, 1), n++) {
    if (FORCE || !kat.ar.days[coptic.iso(g)] || !kat.en.days[coptic.iso(g)]) dates.push(g);
  }
  console.log(`${coptic.iso(from)} .. ${coptic.iso(to)}: ${dates.length} days to download`);
  let done = 0; let failed = 0;
  const save = () => {
    for (const lang of ['ar', 'en']) {
      fs.writeFileSync(path.join(OUT_K, `${lang}.json`), JSON.stringify({ ...kat[lang], source: 'st-takla.org', fetched: new Date().toISOString() }));
      fs.writeFileSync(path.join(OUT_S, `${lang}.json`), JSON.stringify({ ...syn[lang], source: 'st-takla.org', fetched: new Date().toISOString() }));
    }
  };
  async function work(g) {
    const date = coptic.iso(g); const c = coptic.toCoptic(g);
    try {
      const [ha, he] = [await getPage('ar', g), await getPage('en', g)];
      let ar = ha && parseDay(ha, 'ar'); const en = he && parseDay(he, 'en');
      if (!ar || !en) { failed++; console.log(`  ${date}: page not understood`); return; }
      ar = arabicFromRefs(ar, en);
      for (const [lang, d] of [['ar', ar], ['en', en]]) {
        if (d.synax && (!syn[lang].days[coptic.key(c)] || FORCE)) syn[lang].days[coptic.key(c)] = d.synax;
        const day = { coptic: c, title: d.title, items: d.items };
        store(kat[lang], day);
        kat[lang].days[date] = day;
      }
    } catch (e) { failed++; console.log(`  ${date}: ${e.message}`); }
    if (++done % 20 === 0) { console.log(`  ${done}/${dates.length}`); save(); }
  }
  const queue = dates.slice();
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => { while (queue.length) await work(queue.shift()); }));
  // keep the days in date order
  for (const lang of ['ar', 'en']) kat[lang].days = Object.fromEntries(Object.entries(kat[lang].days).sort(([a], [b]) => a.localeCompare(b)));
  save();
  const sz = (f) => (fs.statSync(f).size / 1048576).toFixed(1) + ' MB';
  console.log(`done: ${Object.keys(kat.ar.days).length} days, synaxarium ${Object.keys(syn.ar.days).length} ar / ${Object.keys(syn.en.days).length} en Coptic days; ${failed} failed`);
  console.log(`  katameros ar ${sz(path.join(OUT_K, 'ar.json'))}, en ${sz(path.join(OUT_K, 'en.json'))}`);
  if (unknownBooks.size) console.log('  unknown book names:', [...unknownBooks].join(' | '));
})();
