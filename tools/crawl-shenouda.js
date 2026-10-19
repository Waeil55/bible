// Downloads H.H. Pope Shenouda III's chapter contemplations from st-takla.org (with the site's permission
// notice for his books) and stores them like the other pastors' explanations:
//   data/commentary/ar/shenouda/<Book>/<chapter>.json   (Jonah 1-4, Song of Songs 1-8, Psalms 3, 6, 20, 51, 120, 121, 123, 130, 134, 147)
//   data/commentary/en/shenouda/Jonah/<chapter>.json    (his own English edition of the Jonah book)
// Psalms are filed under the numbering of the app's Bible (Van Dyke / Hebrew); the Pope uses the Coptic (Septuagint) one.
// His pages have no verse anchors: the verse index comes from the verses he quotes (tools/verse-quotes.js).
// Resumable (existing chapters are skipped). Usage: node tools/crawl-shenouda.js [--force]
const fs = require('fs');
const path = require('path');
const { extract, fetchPage } = require('./crawl-commentary');
const { quoteIndex } = require('./verse-quotes');
const bible = require('../lib/bible');

const OUT = path.join(__dirname, '..', 'data', 'commentary');
const LOG = path.join(__dirname, '..', 'data', 'crawl-shenouda.log');
const FORCE = process.argv.includes('--force');
const DELAY_MS = 600;
const AUTHOR = 'shenouda';
const NAME = { ar: 'قداسة البابا شنوده الثالث', en: 'H.H. Pope Shenouda III' };
const P = 'https://st-takla.org/Full-Free-Coptic-Books/His-Holiness-Pope-Shenouda-III-Books-Online/';
const B = 'https://st-takla.org/books/pope-sheounda-iii/';
const JONAH = `${P}05-Contemplations-On-The-Book-Of-Jonah-The-Prophet/`;
const NAMES = { Jonah: ['يون', 'يونان'], Song: ['نش', 'نشيد الأناشيد', 'نشيد الأنشاد'], Ps: ['مز', 'مزمور', 'المزمور'] };

// Every work: which pages make up which chapter.
//  - chapters: the site's own per-chapter list of the book's sections (Jonah, Song of Songs)
//  - psalm books: the book's index lists its sections in order; a "psalm-*.html" page starts a psalm
//    (the app's psalm number; null = the rest is not filed)
const WORKS = [
  { book: 'Jonah', title: 'تأملات في سفر يونان النبي', chapters: [1, 2, 3, 4].map(c => ({ ch: c, index: `${JONAH}Ta2amolat-Fi-Sefr-Younan-El-Naby__00-index-Chapters-0${c}.html` })), link: /href="(Ta2amolat-Fi-Sefr-Younan-El-Naby__CH-[^"]+\.html)"/g },
  { book: 'Song', title: 'تأملات في سفر نشيد الأناشيد', chapters: [1, 2, 3, 4, 5, 6, 7, 8].map(c => ({ ch: c, index: `${P}21-Nasheed-El-Anasheed/Song-of-Songs_00-index-2-${c}.html` })), link: /href="(Song-of-Songs_(?!00-)\d\d-[^"]+\.html)"/g },
  { book: 'Ps', title: 'يا رب لماذا كثر الذين يحزنونني (مز 3)', index: `${B}lord-how/index.html`, skip: ['preface.html'], start: 3 },
  { book: 'Ps', title: 'يا رب لا تبكتني بغضبك (مز 6)', index: `${B}do-not-rebuke-me-in-your-anger/index.html`, start: 6 },
  { book: 'Ps', title: 'يستجيب لك الرب (مز 19)', index: `${B}the-lord-answer-you/index.html`, skip: ['preface.html'], start: 20 },
  { book: 'Ps', title: 'تأملات في المزمور الخمسين', index: `${B}thanksgiving-psalm-50/index2.html`, start: 51 },
  { book: 'Ps', title: 'تأملات في بعض مزامير الغروب', index: `${B}contemplations-vespers/index.html`, skip: ['preface.html'],
    groups: { 'psalm-122-123.html': 123, 'psalm-119-120.html': 120, 'psalm-121-122.html': 121 } },
  { book: 'Ps', title: 'تأملات في مزامير وقطع النوم', index: `${B}contemplations-compline/index.html`, skip: ['introduction.html'],
    groups: { 'psalm-130.html': 130, 'psalm-134.html': 134, 'psalm-147.html': 147, 'sections.html': null } },
];
// English edition of the Jonah book: its 21 sections in the order of the Arabic one (7 + 1 + 4 + 9 per chapter).
const JONAH_EN = { index: `${JONAH}En/Contemplations-Jonah-00-index.html`, link: /href="(Contemplations-Jonah-(\d\d)-[^"]+\.html)"/g, chapterOf: n => (n <= 7 ? 1 : n <= 8 ? 2 : n <= 12 ? 3 : 4) };

const sleep = ms => new Promise(r => setTimeout(r, ms));
function log(s) { console.log(s); fs.appendFileSync(LOG, `${new Date().toISOString()} ${s}\n`); }
const cache = new Map();
async function get(url) {
  if (cache.has(url)) return cache.get(url);
  const html = await fetchPage(url);
  cache.set(url, html);
  await sleep(DELAY_MS);
  return html;
}
// The article only: book pages end with a previous/next table and the site's links.
function bodyOf(html) {
  const s = html.indexOf('id="bodytext"');
  let b = s < 0 ? html : html.slice(s);
  const e = b.search(/<table[^>]*class="toccolours/);
  return e > 0 ? b.slice(0, e) : b;
}
function linksIn(html, re) {
  const seen = new Set(), out = [];
  for (const m of bodyOf(html).matchAll(re)) if (!seen.has(m[1])) { seen.add(m[1]); out.push(m); }
  return out;
}
// One section page -> { url, title, html, text } (book header headings removed).
async function section(url) {
  const html = await get(url);
  if (!html) { log(`  404 ${url}`); return null; }
  const ex = extract(html.slice(0, html.indexOf('id="bodytext"')) + bodyOf(html));
  if (!ex || ex.text.length < 80) { log(`  empty ${url}`); return null; }
  let light = ex.html.replace(/^(\s*<h3>(?:(?!<\/h3>)[\s\S])*<\/h3>)+/, m => m.replace(/<h3>((?:(?!<\/h3>)[\s\S])*)<\/h3>/g, (h, t) => /كتب قبطية|^\s*كتاب |البابا شنود|Coptic Books|Pope Shenouda/i.test(t.replace(/<[^>]+>/g, '')) ? '' : h)).trim();
  light = light.replace(/(<p>[^<]*(https?:\/\/st-takla\.org|tak\.la\/|تقصير الرابط)[\s\S]*)$/, '').trim();
  const text = light.replace(/<br>/g, '\n').replace(/<\/(p|h3)>/g, '\n').replace(/<[^>]+>/g, '').replace(/[ \t\r]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  const t = (html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
  return { url, title: t.split('|')[0].split(' - ')[0].trim(), html: light, text };
}

// The Pope's psalm references use the Coptic numbering (null: Ps 147 is LXX 147 = Hebrew 147:12-20, verses shifted).
const PS_LXX = { 3: 3, 6: 6, 20: 19, 51: 50, 120: 119, 121: 120, 123: 122, 130: 129, 134: 133, 147: null };
function indexFor(lang, book, ch, html) {
  const verses = (bible.getChapter(book, ch) || { verses: [] }).verses.map(v => v[lang]);
  const refCh = book === 'Ps' ? PS_LXX[ch] : ch;
  const names = refCh == null ? [] : lang === 'ar' ? NAMES[book] : book === 'Jonah' ? ['Jonah', 'Jon'] : [book];
  return quoteIndex(html, verses, { lang, chapter: refCh, bookNames: names });
}
// node tools/crawl-shenouda.js --reindex : recompute the verse index of the stored chapters
function reindex() {
  for (const lang of ['ar', 'en']) {
    const dir = path.join(OUT, lang, AUTHOR);
    if (!fs.existsSync(dir)) continue;
    for (const book of fs.readdirSync(dir)) for (const f of fs.readdirSync(path.join(dir, book))) {
      const file = path.join(dir, book, f), rec = JSON.parse(fs.readFileSync(file, 'utf8'));
      const vi = indexFor(lang, book, rec.chapter, rec.html);
      if (vi.length) rec.verseIndex = vi; else delete rec.verseIndex;
      fs.writeFileSync(file, JSON.stringify(rec));
      console.log(`[${lang}] ${book} ${rec.chapter}: ${vi.length} verse marks, verses ${[...new Set(vi.flatMap(e => e.v))].sort((a, b) => a - b).join(',')}`);
    }
  }
}

async function save(lang, book, ch, work, parts, extra = {}) {
  const html = parts.map(p => p.html).join('\n');
  const rec = {
    book, chapter: ch, author: AUTHOR, authorName: NAME[lang], ...(lang === 'en' ? { lang: 'en' } : {}), title: work,
    source: parts[0].url, sources: parts.map(p => p.url), parts: parts.length, fetched: new Date().toISOString(),
    text: parts.map(p => p.text).join('\n\n'), html, ...extra,
  };
  const vi = indexFor(lang, book, ch, html);
  if (vi.length) rec.verseIndex = vi;
  const f = path.join(OUT, lang, AUTHOR, book, `${ch}.json`);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(rec));
  log(`[${lang}] ${book} ${ch}: ${parts.length} pages, ${rec.text.length} chars, ${vi.length} verse marks`);
}
const exists = (lang, book, ch) => !FORCE && fs.existsSync(path.join(OUT, lang, AUTHOR, book, `${ch}.json`));

async function crawlWork(w) {
  // chapter -> page urls
  const plan = new Map();
  if (w.chapters) {
    for (const c of w.chapters) {
      if (exists('ar', w.book, c.ch)) continue;
      const idx = await get(c.index);
      if (!idx) { log(`  no index ${c.index}`); continue; }
      plan.set(c.ch, linksIn(idx, w.link).map(m => new URL(m[1], c.index).href));
    }
  } else {
    const idx = await get(w.index);
    if (!idx) { log(`  no index ${w.index}`); return; }
    let cur = w.start || null;
    for (const m of linksIn(idx, /href="([a-z0-9][\w-]*\.html)"/g)) {
      const f = m[1];
      if (/^index\d*\.html$/.test(f) || (w.skip || []).includes(f)) continue;
      if (w.groups && f in w.groups) cur = w.groups[f];
      if (!cur) continue;
      if (!plan.has(cur)) plan.set(cur, []);
      plan.get(cur).push(new URL(f, w.index).href);
    }
  }
  for (const [ch, urls] of plan) {
    if (exists('ar', w.book, ch)) continue;
    const parts = [];
    for (const u of [...new Set(urls)]) { const s = await section(u); if (s) parts.push(s); }
    if (parts.length) await save('ar', w.book, ch, w.title, parts);
  }
}

async function crawlJonahEn() {
  const idx = await get(JONAH_EN.index);
  if (!idx) { log('  no English Jonah index'); return; }
  const byCh = new Map();
  for (const m of linksIn(idx, JONAH_EN.link)) {
    const ch = JONAH_EN.chapterOf(+m[2]);
    if (!byCh.has(ch)) byCh.set(ch, []);
    byCh.get(ch).push(new URL(m[1], JONAH_EN.index).href);
  }
  for (const [ch, urls] of byCh) {
    if (exists('en', 'Jonah', ch)) continue;
    const parts = [];
    for (const u of urls) { const s = await section(u); if (s) parts.push(s); }
    if (parts.length) await save('en', 'Jonah', ch, 'Contemplations on the Book of Jonah the Prophet', parts, { sourceName: 'St-Takla.org (English edition)', range: null });
  }
}

if (require.main === module && process.argv.includes('--reindex')) reindex();
else if (require.main === module) (async () => {
  const t0 = Date.now();
  for (const w of WORKS) { try { await crawlWork(w); } catch (e) { log(`${w.book} ${w.title}: ERROR ${e.message}`); } }
  try { await crawlJonahEn(); } catch (e) { log(`Jonah en: ERROR ${e.message}`); }
  log(`finished in ${Math.round((Date.now() - t0) / 1000)} s`);
})();
