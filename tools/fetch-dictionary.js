// Bible dictionaries, Arabic and English, stored in the app (no AI involved):
//   ar: "قاموس الكتاب المقدس | دائرة المعارف الكتابية المسيحية" on st-takla.org (the site the app already uses for the
//       commentaries, Agpeya and readings). Letter pages -> entry pages, windows-1256, the article in div#bodytext.
//   en: Easton's Bible Dictionary (M. G. Easton, 1897; public domain) from the Christian Classics Ethereal Library's
//       ThML edition (one XML file; its <DC.Rights> says "Public Domain"). Bible references there are already parsed.
// Downloads are kept in data/dictionary/.raw/ (not in git) so a re-run only fetches what is missing, then
//   data/dictionary/<lang>/index.json     [[id, headword, normalised keys, flags], ...] (the app loads this once)
//   data/dictionary/<lang>/<shard>.json   { id: { t: title, h: light html } }        (entries, fetched on demand)
// Usage:
//   node tools/fetch-dictionary.js            # both languages: download what is missing, then build
//   node tools/fetch-dictionary.js ar         # one language
//   node tools/fetch-dictionary.js --build    # build from the downloads only (no network)
const fs = require('fs');
const path = require('path');
const { fetchPage } = require('./crawl-commentary');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'dictionary');
const RAW = path.join(OUT, '.raw');
const AR_BASE = 'https://st-takla.org/Full-Free-Coptic-Books/FreeCopticBooks-002-Holy-Arabic-Bible-Dictionary/';
const EN_URL = 'https://ccel.org/ccel/easton/ebd2.xml';
const LETTERS = ['01_A/A_WORD', '02_B/B_WORD', '03_T/T_WORD', '04_TH/TH_WORD', '05_G/G_WORD', '06_H/H_WORD', '07_KH/kh_WORD',
  '08_D/d_WORD', '09_ZAL/zal_WORD', '10_R/R_WORD', '11_Z/Z_WORD', '12_S/S_WORD', '13_SH/SH_WORD', '14_SAD/SAD_WORD',
  '15_DAD/DAD_WORD', '16_TAH/TAH_WORD', '17_ZAH/ZAH_WORD', '18_EN/EN_WORD', '19_J/j_WORD', '20_F/f_WORD', '21_KAF/KAF_WORD',
  '22_K/K_WORD', '23_L/L_WORD', '24_M/M_WORD', '25_N/N_WORD', '26_HA/HA_WORD', '27_O/O_WORD', '28_E/E_WORD'];
const CONCURRENCY = 2;
const DELAY_MS = 400;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const args = process.argv.slice(2);
const BUILD_ONLY = args.includes('--build');
const langs = args.filter(a => a === 'ar' || a === 'en');
if (!langs.length) langs.push('ar', 'en');

// A page of the Arabic dictionary: "<dir>/<stem>" from a link on a page at `base`, or null for anything else.
function arKey(href, base) {
  let u; try { u = new URL(href, base); } catch { return null; }
  if (u.hostname !== 'st-takla.org' || !u.pathname.startsWith(new URL(AR_BASE).pathname)) return null;
  const m = u.pathname.slice(new URL(AR_BASE).pathname.length).match(/^(\d\d_[A-Z]+)\/([A-Za-z]+_[\w-]+)\.html$/i);
  return m ? `${m[1]}/${m[2]}` : null;
}
// Only the article: from div#bodytext to the site's footer.
function bodyOf(html) {
  const s = html.indexOf('id="bodytext"');
  if (s < 0) return null;
  let body = html.slice(html.lastIndexOf('<', s));
  for (const mk of ['<div id="footer', 'class="footer', 'الكتاب المقدس :']) { const k = body.indexOf(mk, 200); if (k > 0) body = body.slice(0, k); }
  return body;
}

async function downloadAr() {
  const dir = path.join(RAW, 'ar');
  fs.mkdirSync(dir, { recursive: true });
  const file = (key) => path.join(dir, key.replace('/', '__') + '.html');
  const seen = new Set(LETTERS), queue = [...LETTERS];
  let fetched = 0, missing = 0, n = 0;
  const linksOf = (key, body) => {
    for (const m of body.matchAll(/href="([^"#]+)/gi)) {
      const k = arKey(m[1], AR_BASE + key + '.html');
      if (k && !seen.has(k)) { seen.add(k); queue.push(k); }
    }
  };
  async function one(key) {
    const f = file(key);
    if (fs.existsSync(f)) { linksOf(key, fs.readFileSync(f, 'utf8')); return; }
    const html = await fetchPage(AR_BASE + key + '.html');
    const body = html && bodyOf(html);
    if (!body) { missing++; fs.writeFileSync(f, ''); return; } // remembered as missing
    fs.writeFileSync(f, body); fetched++;
    linksOf(key, body);
    await sleep(DELAY_MS);
  }
  while (queue.length) {
    const batch = queue.splice(0, CONCURRENCY);
    await Promise.all(batch.map(k => one(k).catch(e => console.log(`  ${k}: ${e.message}`))));
    n += batch.length;
    if (n % 200 < CONCURRENCY) console.log(`  ar: ${n} pages seen, ${queue.length} waiting, ${fetched} downloaded now, ${missing} missing`);
  }
  console.log(`ar: ${seen.size} pages, ${fetched} downloaded now, ${missing} missing`);
}

async function downloadEn() {
  const f = path.join(RAW, 'en', 'easton-ebd2.xml');
  if (fs.existsSync(f)) return;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const res = await fetch(EN_URL, { headers: { 'User-Agent': 'Mozilla/5.0 AgapeBibleApp/1.0 (personal study use)' } });
  if (!res.ok) throw new Error('Easton: HTTP ' + res.status);
  fs.writeFileSync(f, Buffer.from(await res.arrayBuffer()));
  console.log('en: Easton downloaded');
}

// ---------------------------------------------------------------- building ----------------------------------------------------------------
const Core = require('../public/dictionary.js');
const bible = require('../lib/bible');
const { AR_ABBR } = require('../lib/refs');

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => {
  if (e[0] === '#') { const c = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(c) ? String.fromCodePoint(c) : all; }
  return ENT[e.toLowerCase()] ?? all;
});
const textOf = (h) => decode(h.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const bookById = new Map(bible.books.map(b => [b.id, b]));
const refAttr = (b, c, v) => { const bk = bookById.get(b); if (!bk || !(c >= 1 && c <= bk.chapters)) return null; return v ? `${b}.${c}.${v}` : `${b}.${c}`; };

// Light HTML: paragraphs, headings (h3), bold, italics, line breaks, lists as paragraphs, and the app's own links
// (<a data-e="entry id"> to another entry, <a data-v="Book.c.v"> to the Bible). Everything else is dropped.
function lighten(h) {
  return h
    .replace(/<(\/?)h[1-6]\b[^>]*>/gi, (m, c) => (c ? '</h3>' : '<h3>'))
    .replace(/<(\/?)strong\b[^>]*>/gi, '<$1b>').replace(/<b\b[^>]*>/gi, '<b>')
    .replace(/<(\/?)em\b[^>]*>/gi, '<$1i>').replace(/<i\b[^>]*>/gi, '<i>')
    .replace(/<(\/?)li\b[^>]*>/gi, (m, c) => (c ? '</p>' : '<p>'))
    .replace(/<p\b[^>]*>/gi, '<p>').replace(/<br\s*\/?>/gi, '<br>')
    .replace(/<(?!\/?(p|h3|b|i|br)\b|a data-[ev]="|\/a>)[^>]*>/gi, ' ');
}
function tidy(h) {
  h = decode(h).replace(/[ \t\r\n ]+/g, ' ');
  for (let k = 0; k < 3; k++) {
    h = h.replace(/<(b|i)>\s*<\/\1>/g, ' ').replace(/<p>\s*(<br>\s*)*<\/p>/g, '').replace(/<h3>\s*<\/h3>/g, '')
      .replace(/(<br>\s*){2,}/g, '<br>').replace(/<p>\s*(?=<p>)/g, '').replace(/<\/p>\s*<\/p>/g, '</p>');
  }
  return h.replace(/\s+<\/(p|h3)>/g, '</$1>').replace(/<(p|h3)>\s+/g, '<$1>').replace(/\s*(<\/?(p|h3)>)\s*/g, '$1').trim();
}

// Arabic Bible references in an entry's text, e.g. "(تك 21: 31)", "(يش 15: 28؛ 19: 2)": links to the verse.
const abbrs = []; for (const [id, names] of Object.entries(AR_ABBR)) for (const n of names) abbrs.push([n, id]);
// the dictionary also writes numbered books as "1 أي" (Chronicles), "1 تيموثاوس", "2ملوك"
abbrs.push(['أش', 'Isa'], ['أشعياء', 'Isa'], ['نحم', 'Neh'], ['أرميا', 'Jer'], ['أر', 'Jer'], ['إس', 'Esth'], ['الأعمال', 'Acts'], ['غلا', 'Gal'], ['عدد', 'Num'], ['يوء', 'Joel']);
const NUMBERED = { Sam: ['صم', 'صموئيل'], Kgs: ['مل', 'ملوك', 'الملوك'], Chr: ['أي', 'أخ', 'اخ', 'أخبار', 'اخبار', 'أخبار الأيام', 'اخبار الايام'], Cor: ['كو', 'كورنثوس'],
  Thess: ['تس', 'تسالونيكي'], Tim: ['تي', 'تيمو', 'تيموثاوس'], Pet: ['بط', 'بطرس'], John: ['يو', 'يوحنا'], Macc: ['مك', 'مكا', 'مكابيين', 'المكابيين'] };
for (const [b, names] of Object.entries(NUMBERED)) for (let n = 1; n <= 3; n++) if (bookById.has(n + b)) for (const x of names) abbrs.push([`${n} ${x}`, n + b], [`${n}${x}`, n + b]);
for (const a of abbrs) a[0] = a[0].replace(/ى/g, 'ي'); // matched on the text with ي for ى
abbrs.sort((a, b) => b[0].length - a[0].length);
const abbrId = new Map(abbrs);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// a reference, then more verses of the same chapter ("، 10", "-12")
const VTAIL = String.raw`((?:\s*[-–]\s*\d{1,3})?(?:\s*[،,]\s*\d{1,3}(?:\s*[-–]\s*\d{1,3})?(?!\s*[:：\d]))*)`;
const AR_REF = new RegExp(String.raw`(^|[\s(\[،,;؛:«"\-])(` + abbrs.map(a => esc(a[0])).join('|') + String.raw`)\s*(\d{1,3})\s*[:：]\s*(\d{1,3})` + VTAIL, 'g');
const AR_MORE = new RegExp(String.raw`^(\s*[؛;،,]\s*(?:و\s*)?)(\d{1,3})\s*[:：]\s*(\d{1,3})` + VTAIL);
// "21: 31" is chapter 21, verse 31; written without the space ("29:1") the numbers are often the other way round
// (verse:chapter, as typed right to left; in the downloaded pages 398 of these fit only that way round, none only
// the written order), so verse:chapter is read first when it names a real verse.
const verseCount = (b, c) => { const ch = bible.getChapter(b, c); return ch ? ch.verses.length : 0; };
function arRef(book, s) {
  const m = s.match(/(\d{1,3})\s*[:：](\s*)(\d{1,3})/); if (!m) return null;
  const a = +m[1], b = +m[3];
  if (!m[2] && b >= 1 && a <= verseCount(book, b)) return refAttr(book, b, a);
  return refAttr(book, a, b);
}
function linkArRefs(text) {
  let out = '', last = 0;
  for (const m of text.replace(/ى/g, 'ي').matchAll(AR_REF)) {
    const book = abbrId.get(m[2]);
    m[0] = text.slice(m.index, m.index + m[0].length);
    const r = arRef(book, m[0]);
    if (!r) continue;
    const s = m.index + m[1].length;
    out += text.slice(last, s) + `<a data-v="${r}">${m[0].slice(m[1].length)}</a>`;
    last = m.index + m[0].length;
    // "؛ 19: 2" after a reference is the same book
    for (let mm; (mm = AR_MORE.exec(text.slice(last)));) {
      const r2 = arRef(book, mm[0]); if (!r2) break;
      out += mm[1] + `<a data-v="${r2}">${mm[0].slice(mm[1].length)}</a>`;
      last += mm[0].length;
    }
  }
  return out + text.slice(last);
}
// apply fn to the text outside tags and outside links
function mapText(h, fn) {
  let inA = 0;
  return h.split(/(<[^>]+>)/).map(p => {
    if (p[0] === '<') { if (/^<a\b/i.test(p)) inA++; else if (/^<\/a>/i.test(p)) inA = Math.max(0, inA - 1); return p; }
    return inA ? p : fn(p);
  }).join('');
}

// The Arabic entries often add the English name after the Arabic one ("تارح Terah"); the app shows Arabic alone.
const LAT = 'A-Za-z\\u00C0-\\u024F';
const LAT_PAREN = new RegExp(`\\s*\\([^()\\u0600-\\u06FF]*[${LAT}][^()\\u0600-\\u06FF]*\\)`, 'g');
const LAT_RUN = new RegExp(`\\s*[${LAT}][${LAT}0-9'’\\-]*(?:[\\s,:;{}()\\-–.]+[${LAT}0-9][${LAT}0-9'’\\-]*)*\\.?`, 'g');
function noLatin(t) {
  if (!/[A-Za-z]/.test(t)) return t;
  return t.replace(LAT_PAREN, '').replace(LAT_RUN, '')
    .replace(/"\s*"|«\s*»|\(\s*\)|\[\s*\]/g, '').replace(/\s+([.,،؛:)])/g, '$1').replace(/([،,])\s*(?=[.،,])/g, '').replace(/ {2,}/g, ' ');
}

function cleanAr(body, key, ids) {
  let h = body;
  for (const mk of ['<hr class="style-two"', '<!-- footer']) { const k = h.indexOf(mk); if (k > 0) h = h.slice(0, k); }
  const t = h.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const title = t ? textOf(t[1]) : '';
  if (t) h = h.slice(t.index + t[0].length); // the series' header and the entry's title (shown by the app)
  h = h.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  // pictures and their captions: tables made only for a picture (innermost first), then any caption left
  for (let k = 0; k < 4; k++) h = h.replace(/<table\b(?:(?!<table\b)[\s\S])*?<\/table>/gi, (m) => (/<img\b|class="caption"|St-Takla\.org Image|صورة في/.test(m) ? ' ' : m));
  h = h.replace(/<p\b[^>]*class="caption"[\s\S]*?(<\/p>|(?=<p\b)|<\/div>)/gi, ' ').replace(/<img\b[^>]*>/gi, ' ');
  // the line of the name in other languages ("← اللغة الإنجليزية: …"): only Arabic is shown
  h = h.replace(/<p\b[^>]*>(?:(?!<\/?p\b)[\s\S])*?(?:&#8592;|←)(?:(?!<\/?p\b)[\s\S])*?(?:<\/p>|(?=<p\b))/gi, (m) => (/اللغة/.test(m) ? ' ' : m));
  // links: to another entry of the dictionary, or none
  h = h.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (m, attrs, inner) => {
    const href = (attrs.match(/href\s*=\s*"([^"]*)"/i) || [])[1];
    const k = href && arKey(href, AR_BASE + key + '.html');
    const id = k && ids.get(k);
    return id ? `<a data-e="${id}">${inner}</a>` : inner;
  }).replace(/<a\b(?! data-e=")[^>]*>/gi, '');
  h = tidy(lighten(h));
  // the site's own notes ("انظر المزيد عن هذا الموضوع هنا في موقع الأنبا تكلا ...")
  h = h.replace(/[،,]?\s*(?:و\s*)?(?:ا|إ|أ)?(?:نظر|تجد) المزيد عن هذا الموضوع هنا في موقع الأنبا تكلا\s*(?:هيمانوت|هيمانوت)?[^.<]*\.?/g, '')
    .replace(/<p>[^<]*(?:St-Takla\.org|صورة في موقع الأنبا تكلا)[^<]*<\/p>/g, '');
  h = h.split(/(<[^>]+>)/).map(p => (p[0] === '<' ? p : noLatin(p))).join('');
  h = mapText(h, linkArRefs);
  return { title, html: tidy(h) };
}

// the names in a headword ("أب | أبو"); with `inner`, also what is in brackets ("أهوليبة (أورشليم)": another thing's name)
function arTitleKeys(title, inner = false) {
  const out = [];
  const t = title.replace(/\s*-\s*فهرس\s*$/, '');
  // "أليعازر ابن فينحاس، كاهن": after a comma comes a description, not a name
  for (const alt of t.split('|').flatMap(a => { const [name, ...desc] = a.split(/[،,]/); return inner ? [name, ...desc] : [name]; })) {
    const extra = !inner ? [] : [...alt.matchAll(/\(([^)]*)\)/g)].map(m => m[1]);
    for (const a of [alt.replace(/\([^)]*\)/g, ' '), ...extra.filter(x => x.trim().split(/\s+/).length <= 3)]) {
      const k = Core.norm(a, 'ar'); if (!k) continue;
      out.push(k);
      if (k.startsWith('ال') && k.length >= 5) out.push(k.slice(2));
    }
  }
  return out;
}

function buildAr() {
  const dir = path.join(RAW, 'ar');
  if (!fs.existsSync(dir)) { console.log('ar: nothing downloaded'); return null; }
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.html'));
  const keyOf = (f) => f.slice(0, -5).replace('__', '/');
  // entry ids: the page's file name (e.g. B_004), upper case
  const ids = new Map(), owner = new Map();
  for (const f of files) {
    const key = keyOf(f), stem = key.split('/')[1];
    if (/_WORD$/i.test(stem)) continue;
    if (!fs.statSync(path.join(dir, f)).size) continue;
    const id = stem.toUpperCase();
    if (owner.has(id)) { console.log(`  ar: two pages named ${id}: ${owner.get(id)}, ${key}`); continue; }
    owner.set(id, key); ids.set(key, id);
  }
  // the letter pages: each entry's headword (the link's text) and its letter
  const head = new Map(), letter = new Map(), alias = new Map();
  LETTERS.forEach((L, li) => {
    const f = path.join(dir, L.replace('/', '__') + '.html');
    if (!fs.existsSync(f)) return;
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/<a\b[^>]*href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const id = ids.get(arKey(m[1], AR_BASE + L + '.html')); if (!id) continue;
      const t = textOf(m[2]); if (!t) continue;
      if (!head.has(id)) { head.set(id, t); letter.set(id, li); } else if (!alias.has(id)) alias.set(id, t);
    }
  });
  const dirLetter = new Map(LETTERS.map((L, i) => [L.split('/')[0], i]));
  const entries = [];
  for (const [key, id] of ids) {
    const { title, html } = cleanAr(fs.readFileSync(path.join(dir, key.replace('/', '__') + '.html'), 'utf8'), key, ids);
    if (!html && !title) continue;
    const word = head.get(id) || title;
    // the letter pages' headwords find the entry in a verse; the page's own heading and bracketed names only in a search
    const names = [...new Set([...arTitleKeys(word), ...(alias.has(id) ? arTitleKeys(alias.get(id)) : [])])];
    const more = [...arTitleKeys(word, true), ...(alias.has(id) ? arTitleKeys(alias.get(id), true) : []), ...(title ? arTitleKeys(title, true) : [])].filter(k => !names.includes(k));
    const keys = [...names, ...new Set(more.map(k => '!' + k))].filter(k => k && k !== '!');
    entries.push({ id, word: word.replace(/\s*-\s*فهرس\s*$/, ' - فهرس'), title: title || word, html, keys, letter: letter.has(id) ? letter.get(id) : dirLetter.get(key.split('/')[0]) ?? 0, source: AR_BASE + key + '.html' });
  }
  return entries;
}

function buildEn() {
  const f = path.join(RAW, 'en', 'easton-ebd2.xml');
  if (!fs.existsSync(f)) { console.log('en: nothing downloaded'); return null; }
  const xml = fs.readFileSync(f, 'utf8');
  const raw = [...xml.matchAll(/<term\b[^>]*>([\s\S]*?)<\/term>\s*<def\b[^>]*>([\s\S]*?)<\/def>/g)].map(m => ({ word: textOf(m[1]), def: m[2] }));
  const used = new Set();
  for (const e of raw) {
    let id = e.word.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';
    if (used.has(id)) { let k = 2; while (used.has(id + '-' + k)) k++; id += '-' + k; }
    used.add(id); e.id = id;
  }
  // cross references ("?term=moses" or "ebd2.Nineveh.html") by headword
  const byWord = new Map();
  for (const e of raw) { const k = Core.norm(e.word, 'en'); if (!byWord.has(k)) byWord.set(k, e.id); }
  const resolve = (href) => {
    const m = href.match(/[?&]term=([^&"]+)/) || href.match(/ebd2\.([^./]+)\.html/);
    if (!m) return null;
    const w = Core.norm(decodeURIComponent(m[1].replace(/\+/g, ' ')), 'en');
    return byWord.get(w) || byWord.get(w.replace(/s$/, '')) || null;
  };
  const primary = new Set(raw.map(e => Core.norm(e.word, 'en')));
  return raw.map(e => {
    let h = e.def
      .replace(/<scripRef\b[^>]*parsed="\|([^|]*)\|(\d+)\|(\d+)\|[^"]*"[^>]*>([\s\S]*?)<\/scripRef>/g, (m, b, c, v, inner) => {
        const r = refAttr(b, +c, +v || 0); return r ? `<a data-v="${r}">${inner}</a>` : inner;
      })
      .replace(/<scripRef\b[^>]*>([\s\S]*?)<\/scripRef>/g, '$1')
      .replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, (m, href, inner) => { const id = resolve(href); return id && id !== e.id ? `<a data-e="${id}">${inner}</a>` : inner; });
    h = tidy(lighten(h));
    const k = Core.norm(e.word, 'en'), keys = [k];
    // "Babel, tower of": also "Babel", unless that is an entry of its own
    const first = Core.norm(e.word.split(',')[0], 'en'); if (first && first !== k && !primary.has(first)) keys.push(first);
    const c = (k[0] || 'a').charCodeAt(0) - 97;
    return { id: e.id, word: e.word, title: e.word, html: h, keys, letter: c >= 0 && c < 26 ? c : 0 };
  });
}

// Keys found in too many verses (function words that happen to be headwords) are kept for searching but not listed for a verse.
const COMMON_AT = { ar: 1200, en: 900 };
function markCommon(lang, rows) {
  const find = Core.matcher(rows, lang, { all: true });
  const count = new Map();
  for (const b of bible.books) for (let c = 1; c <= b.chapters; c++) {
    const ch = bible.getChapter(b.id, c);
    for (const v of ch.verses) for (const hit of find(v[lang] || '')) count.set(hit.key, (count.get(hit.key) || 0) + 1);
  }
  const top = [...count].sort((a, b) => b[1] - a[1]);
  const common = new Set(top.filter(([, n]) => n > COMMON_AT[lang]).map(([k]) => k));
  console.log(`  ${lang}: most frequent in verses: ${top.slice(0, 40).map(([k, n]) => `${k} ${n}${common.has(k) ? '!' : ''}`).join(', ')}`);
  return { common, count };
}

function build(lang) {
  const entries = lang === 'ar' ? buildAr() : buildEn();
  if (!entries) return;
  const coll = new Intl.Collator(lang);
  entries.sort((a, b) => a.letter - b.letter || coll.compare(Core.norm(a.word, lang), Core.norm(b.word, lang)));
  // Arabic words that are also headwords but in a verse are mostly something else: particles, verbs, numbers,
  // pronoun forms and homographs (ذهب went / gold, عليه on him / upper room, متى when / Matthew); never listed for a verse
  const STOP = { ar: ('ولد ساق من الي علي في ان لا ما هو هي كل قد وقد لم لن او ثم عن مع يا ها الا اذ اذا كان قال وكل وان والي عليه بين امام قبل حين حول وسط عني ام متي مثل '
    + 'عدد راء ينا انيه لبني مره مراه ويل جعل فعل صنع صعد نزل وضع وقف قتل يقتل اكل قطع جمع ذهب عمل اعمال مكتوب صالح مكان وجه سيدي '
    + 'ابي ابيه ابنه اخوه شعبه ايدي ملكه عشر ميه الف اربع اربعه سبعه سابع').split(' '), en: [] }[lang];
  const ALLOW = { ar: ['الله', 'اسراييل'], en: [] }[lang]; // frequent, but names worth listing
  const rows = entries.map(e => [e.id, e.word, e.keys.join('|'), e.letter]);
  const { common } = markCommon(lang, rows);
  for (const r of rows) r[2] = r[2].split('|').map(k => (k[0] === '!' || (common.has(k) && !ALLOW.includes(k)) || STOP.includes(k) ? '!' + k.replace(/^!/, '') : k)).join('|');
  // write: the index, and the entries in shards by the id's first part
  const out = path.join(OUT, lang);
  fs.rmSync(path.join(out, 'e'), { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'e'), { recursive: true });
  const shards = new Map();
  for (const e of entries) {
    const s = shardOf(lang, e.id);
    if (!shards.has(s)) shards.set(s, {});
    shards.get(s)[e.id] = lang === 'ar' ? { t: e.title, h: e.html, s: e.source.slice(AR_BASE.length) } : { t: e.title, h: e.html };
  }
  let bytes = 0;
  for (const [s, obj] of shards) { const j = JSON.stringify(obj); fs.writeFileSync(path.join(out, 'e', s + '.json'), j); bytes += Buffer.byteLength(j); }
  const meta = lang === 'ar'
    ? { name: 'قاموس الكتاب المقدس | دائرة المعارف الكتابية المسيحية', source: AR_BASE + 'Kamous-Al-Engeel-index.html', letters: 'ا ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي'.split(' ') }
    : { name: 'Easton\'s Bible Dictionary (M. G. Easton, 1897)', source: EN_URL, letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('') };
  const idx = JSON.stringify({ lang, ...meta, built: new Date().toISOString().slice(0, 10), count: rows.length, rows });
  fs.writeFileSync(path.join(out, 'index.json'), idx);
  console.log(`${lang}: ${rows.length} entries, index ${(Buffer.byteLength(idx) / 1024).toFixed(0)} KB, entries ${(bytes / 1048576).toFixed(1)} MB in ${shards.size} files`);
}
// which entries file holds an entry (the same rule is in lib/dictionary.js)
const shardOf = (lang, id) => (lang === 'ar' ? id.split('_')[0] : id[0]).toUpperCase();

if (require.main === module) (async () => {
  for (const lang of langs) {
    if (!BUILD_ONLY) await (lang === 'ar' ? downloadAr() : downloadEn());
    build(lang);
  }
})().catch(e => { console.error(e); process.exit(1); });
