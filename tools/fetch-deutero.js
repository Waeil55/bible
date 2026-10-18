// Builds the Bible text of the 7 deuterocanonical books of the Coptic canon:
//   data/bible/ar_deutero.json  Arabic  - st-takla.org Bible text (الأسفار القانونية الثانية), tashkeel removed
//   data/bible/en_deutero.json  English - KJV Apocrypha (public domain), from the ebible.org USFM edition
// Same shape as ar_svd.json / en_kjv.json: [{ abbrev, name, chapters: [[verse, ...], ...] }, ...]
// Verse numbering differs between the two editions; verses are placed by their own number and
// gaps are left as empty strings, nothing is dropped.
// Usage: node tools/fetch-deutero.js [--cache DIR] [--keep-tashkeel]
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'data', 'bible');
const args = process.argv.slice(2);
const cacheDir = (args.find(a => a.startsWith('--cache=')) || '').split('=')[1] || (args.includes('--cache') ? args[args.indexOf('--cache') + 1] : null);
const keepTashkeel = args.includes('--keep-tashkeel');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AgapeBibleApp/1.0 (personal study use)';

// id, Arabic name, English name, st-takla book number, chapters, usfm code, ebible file code
const BOOKS = [
  { id: 'Tob', abbrev: 'tob', ar: 'طوبيا', en: 'Tobit', stBook: 17, chapters: 14, usfm: 'TOB' },
  { id: 'Jdt', abbrev: 'jdt', ar: 'يهوديت', en: 'Judith', stBook: 18, chapters: 16, usfm: 'JDT' },
  { id: 'Wis', abbrev: 'wis', ar: 'الحكمة', en: 'Wisdom of Solomon', stBook: 27, chapters: 19, usfm: 'WIS' },
  { id: 'Sir', abbrev: 'sir', ar: 'يشوع بن سيراخ', en: 'Sirach (Ecclesiasticus)', stBook: 28, chapters: 51, usfm: 'SIR' },
  { id: 'Bar', abbrev: 'bar', ar: 'باروخ', en: 'Baruch', stBook: 32, chapters: 6, usfm: 'BAR' },
  { id: '1Macc', abbrev: '1mac', ar: 'المكابيين الأول', en: '1 Maccabees', stBook: 48, chapters: 16, usfm: '1MA' },
  { id: '2Macc', abbrev: '2mac', ar: 'المكابيين الثاني', en: '2 Maccabees', stBook: 49, chapters: 15, usfm: '2MA' },
];
const EBIBLE_ZIP = 'https://ebible.org/Scriptures/eng-kjv_usfm.zip';

async function fetchBuffer(url, cacheName) {
  const cached = cacheDir ? path.join(cacheDir, cacheName) : null;
  if (cached && fs.existsSync(cached)) return fs.readFileSync(cached);
  const res = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (cached) { fs.mkdirSync(path.dirname(cached), { recursive: true }); fs.writeFileSync(cached, buf); }
  return buf;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—' };
const decodeEntities = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => {
  if (e[0] === '#') { const c = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(c) ? String.fromCodePoint(c) : all; }
  return ENT[e.toLowerCase()] ?? all;
});
// Arabic diacritics (harakat, tanween, shadda, sukun, superscript alef, Quranic marks) and tatweel.
const stripTashkeel = s => s.replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '');
const clean = s => s.replace(/\s+/g, ' ').trim();

function place(chapters, ch, verse, text) {
  while (chapters.length < ch) chapters.push([]);
  const arr = chapters[ch - 1];
  while (arr.length < verse) arr.push('');
  arr[verse - 1] = arr[verse - 1] ? arr[verse - 1] + ' ' + text : text;
}

// ---- Arabic: one st-takla page per book, every verse in <div data-usfm="Tob.1.25">...</div>
async function arabicBook(b) {
  const url = `https://st-takla.org/Bibles/BibleSearch/showChapters.php?book=${b.stBook}&from=1&to=${b.chapters}&nod`;
  const html = (await fetchBuffer(url, `ar/${b.id}.html`)).toString('utf8');
  const chapters = [];
  const re = /data-usfm="([A-Za-z0-9]+)\.(\d+)\.(\d+)"[^>]*>([\s\S]*?)<\/div>/g;
  let m, n = 0;
  while ((m = re.exec(html))) {
    let text = clean(decodeEntities(m[4].replace(/<[^>]+>/g, ' ')));
    if (!keepTashkeel) text = clean(stripTashkeel(text));
    place(chapters, Number(m[2]), Number(m[3]), text);
    n++;
  }
  if (chapters.length !== b.chapters) throw new Error(`${b.id}: Arabic page has ${chapters.length} chapters, expected ${b.chapters}`);
  return { book: { abbrev: b.abbrev, chapters, name: b.ar }, verses: n, source: url };
}

// ---- English: ebible.org KJV USFM zip; minimal zip reader (central directory + inflateRaw)
function unzip(buf) {
  const files = new Map();
  let eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('not a zip file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad central directory');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    const lh = localOff;
    const dataStart = lh + 30 + buf.readUInt16LE(lh + 26) + buf.readUInt16LE(lh + 28);
    const data = buf.subarray(dataStart, dataStart + csize);
    files.set(name, () => method === 8 ? zlib.inflateRawSync(data) : method === 0 ? data : (() => { throw new Error('unsupported zip method ' + method); })());
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

function parseUsfm(text) {
  const chapters = [];
  let ch = 0, verse = 0, buf = '';
  const flush = () => { if (ch && verse) { const t = clean(buf); if (t) place(chapters, ch, verse, t); } buf = ''; };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const m = line.match(/^\\(\+?[a-z0-9]+\*?)\s?(.*)$/);
    if (!m) { if (ch && verse) buf += ' ' + line; continue; }
    const [, marker, rest] = m;
    if (marker === 'c') { flush(); ch = parseInt(rest, 10); verse = 0; continue; }
    if (marker === 'v') { flush(); const vm = rest.match(/^(\d+)[^\s]*\s*(.*)$/); if (!vm) continue; verse = parseInt(vm[1], 10); buf = vm[2]; continue; }
    if (/^(p|q\d?|m|pi\d?|li\d?|b|nb|pc|pmo|pm|pr|cls)$/.test(marker)) { if (ch && verse) buf += ' ' + rest; continue; }
    // headings, titles, ids, remarks, section heads: not verse text
  }
  flush();
  // inline markers: footnotes/cross refs removed, character styles unwrapped
  for (const c of chapters) for (let i = 0; i < c.length; i++) {
    c[i] = clean(c[i].replace(/\\f\s[\s\S]*?\\f\*/g, '').replace(/\\x\s[\s\S]*?\\x\*/g, '').replace(/\\\+?[a-z0-9]+\*?/g, ''));
  }
  return chapters;
}

async function englishBooks() {
  const zip = unzip(await fetchBuffer(EBIBLE_ZIP, 'ebible/eng-kjv_usfm.zip'));
  const out = {};
  for (const b of BOOKS) {
    const name = [...zip.keys()].find(k => new RegExp(`^\\d+-${b.usfm}eng-kjv\\.usfm$`, 'i').test(k));
    if (!name) throw new Error(`${b.id}: ${b.usfm} not found in ${EBIBLE_ZIP}`);
    const chapters = parseUsfm(zip.get(name)().toString('utf8'));
    if (chapters.length !== b.chapters) throw new Error(`${b.id}: English has ${chapters.length} chapters, expected ${b.chapters}`);
    out[b.id] = { abbrev: b.abbrev, name: b.en, chapters };
  }
  return out;
}

(async () => {
  const ar = [], en = [];
  const enBooks = await englishBooks();
  for (const b of BOOKS) {
    const a = await arabicBook(b);
    ar.push(a.book); en.push(enBooks[b.id]);
    const arV = a.book.chapters.reduce((s, c) => s + c.filter(Boolean).length, 0);
    const enV = enBooks[b.id].chapters.reduce((s, c) => s + c.filter(Boolean).length, 0);
    console.log(`${b.id.padEnd(6)} ${b.chapters} chapters  ar ${arV} verses  en ${enV} verses`);
    await new Promise(r => setTimeout(r, 400));
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'ar_deutero.json'), JSON.stringify(ar));
  fs.writeFileSync(path.join(OUT, 'en_deutero.json'), JSON.stringify(en));
  console.log('wrote', path.join(OUT, 'ar_deutero.json'), 'and en_deutero.json');
})().catch(e => { console.error(e.message); process.exit(1); });
