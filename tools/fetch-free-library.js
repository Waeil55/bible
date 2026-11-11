// Adds books that are free of copyright to the Library (data/library/en/): Project Gutenberg's books chosen by
// tools/free-library-catalog.js, and books on the Coptic Church and the East from the Internet Archive and tertullian.org,
// which Project Gutenberg does not have. Same files as tools/fetch-library.js:
//   data/library/en/catalog.json        categories -> sections -> books
//   data/library/en/<book>/book.json    the book and its chapter titles, with `pd`: why it is free of copyright
//   data/library/en/<book>/<n>.json     one chapter { t, html, src }
// Raw downloads stay in data/library/.raw/free (not in git): --offline rebuilds from them. Resumable, and one request at a
// time with a gap, as these are charities' servers.
//   node tools/fetch-free-library.js [--offline] [--only=pg3296] [--plan]
const fs = require('fs');
const path = require('path');
const C = require('./free-library-catalog');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'library', 'en');
const RAW = path.join(ROOT, 'data', 'library', '.raw', 'free');
const args = process.argv.slice(2);
const OFFLINE = args.includes('--offline');
const PLAN = args.includes('--plan');
const ONLY = (args.find(a => a.startsWith('--only=')) || '').split('=')[1];
const GAP_MS = 1300;
const MAX_CHAPTER = 90000; // characters: a longer one is cut at a paragraph
const MIN_CHAPTER = 400; // a shorter section joins the next
const AGENT = 'AgapeBible-library-tool';

// Project Gutenberg books kept out although the rules let them through (duplicates, or not a fit on reading them).
const DROP = new Set([
  16769, 13871, 51491, 64837, 42053, // duplicates, and a Didache only in Greek
  18503, 16878, 45620, 34923, 47722, 29268, 38537, 39873, 36996, 55988, 30160, 57328, 47538, 10866, 35110, 42614, 48736, 72268, 3613, 49708,
  // the other churches' shelves: polemics against another church, children's retellings, a namesake, duplicates
  274, 32136, 73959, 62232, 48182, 3614, 7088, 39452, 24890, 12076, 6046, 6047, 6048, 22088,
  6507, 6508, 6509, 6510, 6511, 6512, 6513, 6514, 6515, 6516, // Wake's "suppressed gospels": not read in the Church, and confusing here
]);
// Added by hand, as their catalog class is outside the Christian ones.
const EXTRA = { 131: 'free-spiritual', 2848: 'free-bible', 2849: 'free-bible', 79723: 'free-bible', 79727: 'free-bible', 75434: 'free-bible', 73117: 'free-bible', 46478: 'free-doctrine' };

// Books on the Coptic Church and the East. `pd` names every person and year of death: the reason each is free of copyright.
const COPTIC = [
  { id: 'free-ia-paradise-1', ia: 'theparadiseorgar01unkwuoft', t: 'The Paradise of the Holy Fathers, Volume I', a: 'Palladius, Saint Jerome and others', by: 'tr. E. A. Wallis Budge', pd: 'Tr. E. A. Wallis Budge (d. 1934); published 1907', sec: 'The Desert Fathers' },
  { id: 'free-ia-paradise-2', ia: 'theparadiseorgar00unkwuoft', t: 'The Paradise of the Holy Fathers, Volume II', a: 'Palladius, Saint Jerome and others', by: 'tr. E. A. Wallis Budge', pd: 'Tr. E. A. Wallis Budge (d. 1934); published 1907', sec: 'The Desert Fathers' },
  { id: 'free-ia-butcher-1', ia: 'storyofchurchofe01butc', t: 'The Story of the Church of Egypt, Volume I', a: 'E. L. Butcher', pd: 'E. L. Butcher (d. 1933); published 1897', sec: 'The history of the Coptic Church' },
  { id: 'free-ia-butcher-2', ia: 'storychurchegyp01butcgoog', t: 'The Story of the Church of Egypt, Volume II', a: 'E. L. Butcher', pd: 'E. L. Butcher (d. 1933); published 1897', sec: 'The history of the Coptic Church' },
  { id: 'free-ia-morning', ia: 'copticmorningser00coptuoft', t: "The Coptic Morning Service for the Lord's Day", a: 'The Coptic Church', by: 'tr. John, Marquess of Bute', pd: 'Tr. the Marquess of Bute (d. 1900); published 1908', sec: 'The Liturgy' },
  { id: 'free-ia-lesser-east', ia: 'lessereasternchu00fortuoft', t: 'The Lesser Eastern Churches', a: 'Adrian Fortescue', pd: 'Adrian Fortescue (d. 1923); published 1913', sec: 'The Eastern Churches' },
  ...[['01_part1', 'Part I: Saint Mark to Theonas'], ['02_part2', 'Part II: Peter I to Benjamin I'], ['03_part3', 'Part III: Agathon to Michael I'], ['04_part4', 'Part IV: Mennas I to Joseph']].map(([f, part], i) => ({
    id: `free-hotp-${i + 1}`,
    url: `https://www.tertullian.org/fathers/severus_hermopolis_hist_alex_patr_${f}.htm`,
    t: `History of the Patriarchs of the Coptic Church of Alexandria, ${part}`,
    a: "Severus of Al'Ashmunein",
    by: 'tr. B. Evetts',
    pd: "Severus of Al'Ashmunein (10th century); tr. B. Evetts (d. 1925); published 1904-1915",
    sec: 'The history of the Coptic Church',
  })),
  { id: 'free-nikiu', url: 'https://www.tertullian.org/fathers/nikiu2_chronicle.htm', t: 'The Chronicle of John, Coptic Bishop of Nikiu', a: 'John of Nikiu', by: 'tr. R. H. Charles', pd: 'John of Nikiu (7th century); tr. R. H. Charles (d. 1931); published 1916', sec: 'The history of the Coptic Church' },
];

const CATEGORIES = [
  { id: 'free-coptic', title: 'The Coptic Church and the East' },
  ...C.SHELVES.map(s => ({ id: s.id, title: s.title })),
  ...C.OTHER_SHELVES,
];
const NOTE = 'Free of copyright. Written across the Christian traditions: not all of it reflects Coptic Orthodox teaching.';

// ---------- downloading ----------
let lastFetch = 0;
async function fetchRaw(url, file) {
  const f = path.join(RAW, file);
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  if (OFFLINE) return null;
  const wait = lastFetch + GAP_MS - Date.now();
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  lastFetch = Date.now();
  const res = await fetch(url, { headers: { 'User-Agent': AGENT } });
  if (!res.ok) return null;
  const text = await res.text();
  fs.mkdirSync(RAW, { recursive: true });
  fs.writeFileSync(f, text);
  return text;
}

// ---------- from HTML to clean blocks ----------
const NAMED = { nbsp: ' ', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', aelig: 'æ', AElig: 'Æ', oelig: 'œ', OElig: 'Œ', eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', aacute: 'á', agrave: 'à', acirc: 'â', auml: 'ä', iuml: 'ï', icirc: 'î', oacute: 'ó', ocirc: 'ô', ouml: 'ö', uuml: 'ü', ucirc: 'û', ccedil: 'ç', ntilde: 'ñ', sect: '§', dagger: '†', Dagger: '‡', para: '¶', middot: '·', deg: '°', frac12: '½', frac14: '¼', frac34: '¾', pound: '£', shy: '' };
const decode = (s) => s
  .replace(/&#(\d+);/g, (_, n) => safeChar(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => safeChar(parseInt(n, 16)))
  .replace(/&([a-zA-Z0-9]+);/g, (m, n) => (['amp', 'lt', 'gt', 'quot'].includes(n) ? m : (NAMED[n] ?? '')));
function safeChar(n) {
  if (n === 38) return '&amp;';
  if (n === 60) return '&lt;';
  if (n === 62) return '&gt;';
  return n > 0 && n < 0x10ffff ? String.fromCodePoint(n) : '';
}
const textOf = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

const BLOCK = new Set(['p', 'div', 'li', 'blockquote', 'tr', 'pre', 'dd', 'dt', 'center', 'section', 'article', 'ul', 'ol', 'table', 'br', 'hr']);
const DROP_INSIDE = new Set(['script', 'style', 'head', 'title', 'svg', 'figcaption']);

/** Blocks of a page: { h: level, text } for headings, { html } for paragraphs. Lines that are mostly links (a table of contents) go. */
function blocksOf(html) {
  const blocks = [];
  let buf = '';
  let linked = 0;
  let inLink = false;
  let heading = 0;
  let skip = 0;
  const flush = () => {
    const raw = buf;
    const text = textOf(raw);
    const isList = linked > 0 && linked / Math.max(1, text.length) > 0.6;
    buf = '';
    linked = 0;
    if (!text || isList) return;
    if (/project gutenberg|gutenberg\.org|^\[?pg \d+\]?$|^\[?page \d+\]?$|transcriber's note/i.test(text)) return;
    if (heading) blocks.push({ h: heading, text });
    else blocks.push({ html: raw.replace(/\s+/g, ' ').trim() });
  };
  const re = /<!--[\s\S]*?-->|<![^>]*>|<\?[^>]*>|<(\/?)([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[4] !== undefined) {
      if (skip) continue;
      const t = decode(m[4]);
      buf += t;
      if (inLink) linked += t.trim().length;
      continue;
    }
    if (!m[2]) continue;
    const close = m[1] === '/';
    const tag = m[2].toLowerCase();
    const attrs = m[3] || '';
    if (DROP_INSIDE.has(tag)) {
      skip = Math.max(0, skip + (close ? -1 : /\/\s*$/.test(attrs) ? 0 : 1));
      continue;
    }
    if (skip) continue;
    if (tag === 'span' && /pagenum|pageno|pagenumber/i.test(attrs) && !close) {
      // a printed page's number: drop to the end of the span
      const end = html.indexOf('</span>', re.lastIndex);
      if (end > 0) re.lastIndex = end + 7;
      continue;
    }
    if (/^h[1-6]$/.test(tag)) {
      flush();
      heading = close ? 0 : Number(tag[1]);
      continue;
    }
    if (tag === 'a') {
      if (close) inLink = false;
      else if (/href\s*=\s*["']?#/i.test(attrs)) inLink = true;
      continue;
    }
    if (tag === 'i' || tag === 'em' || tag === 'cite') { if (!heading) buf += close ? '</i>' : '<i>'; continue; }
    if (tag === 'b' || tag === 'strong') { if (!heading) buf += close ? '</b>' : '<b>'; continue; }
    if (BLOCK.has(tag)) { if (!heading) flush(); else if (tag === 'br') buf += ' '; continue; }
  }
  flush();
  return blocks;
}

/** What Project Gutenberg wraps around a book: its notices and licence, taken off whole. */
function withoutWrapper(html) {
  let s = html.replace(/<section[^>]*pg-boilerplate[\s\S]*?<\/section>/gi, '');
  const start = s.search(/\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG[^*]*\*\*\*/i);
  if (start >= 0) s = s.slice(s.indexOf('***', start + 5) + 3);
  const end = s.search(/\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG/i);
  if (end >= 0) s = s.slice(0, end);
  const full = s.search(/START: FULL LICENSE/i);
  if (full >= 0) s = s.slice(0, full);
  return s;
}

/** The notice a book carries, where the catalog says nothing: some books on Project Gutenberg are still under copyright. */
const claimsCopyright = (raw) => /copyrighted project gutenberg|this ebook is copyrighted|copyright laws of your country.*before/i.test(raw.slice(0, 4000)) || /This eBook is in the public domain only in the U/i.test(raw.slice(0, 4000));

// ---------- from plain scanned text to blocks (the Internet Archive's texts) ----------
function blocksOfScan(raw) {
  const lines = raw.replace(/\r/g, '').split('\n');
  // a line seen again and again is a page's running head
  const seen = new Map();
  for (const l of lines) { const k = l.trim().toLowerCase(); if (k.length > 3 && k.length < 70) seen.set(k, (seen.get(k) || 0) + 1); }
  const blocks = [];
  let para = [];
  const flush = () => {
    if (!para.length) return;
    let text = para.join(' ');
    para = [];
    text = text.replace(/(\w)- (\w)/g, '$1$2').replace(/\s+/g, ' ').trim();
    const letters = (text.match(/[A-Za-z]/g) || []).length;
    if (text.length < 3 || letters / text.length < 0.6) return; // scanner's noise
    blocks.push({ html: text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') });
  };
  for (const line of lines) {
    const l = line.trim();
    if (!l) { flush(); continue; }
    if ((seen.get(l.toLowerCase()) || 0) > 5) continue;
    if (/^[\divxlc.\s]{1,8}$/i.test(l)) continue; // a page number
    const head = /^((CHAPTER|BOOK|PART|SECTION)\s+[IVXLC\d]+\b.{0,70}|[IVXLC]{1,6}\.\s*[A-Z][A-Z ,.'-]{6,70})$/.exec(l);
    if (head) {
      flush();
      blocks.push({ h: 2, text: l.replace(/\s+/g, ' ') });
      continue;
    }
    para.push(l);
  }
  flush();
  return blocks;
}

// ---------- cutting into chapters ----------
const SKIP_SECTION = /^(contents|table of contents|the contents|illustrations|list of illustrations|index|general index|index of .*|footnotes?:?|errata|advertisements?|transcriber.*|the full project gutenberg license.*)\.?$/i;
const words = (block) => (block.html ? textOf(block.html).length : block.text.length);

function chaptersOf(blocks, bookTitle) {
  // the heading level that divides the book: the highest with at least three sections of real length
  let level = 0;
  for (const L of [1, 2, 3, 4]) {
    let parts = 0;
    let size = 0;
    for (const b of blocks) {
      if (b.h === L) { if (size >= MIN_CHAPTER) parts++; size = 0; } else size += words(b);
    }
    if (size >= MIN_CHAPTER) parts++;
    if (parts >= 3) { level = L; break; }
  }
  const raw = [];
  let cur = { t: '', blocks: [] };
  for (const b of blocks) {
    if (level && b.h === level) {
      raw.push(cur);
      cur = { t: b.text, blocks: [] };
    } else cur.blocks.push(b);
  }
  raw.push(cur);
  const kept = raw.filter(c => !SKIP_SECTION.test(c.t.trim()));

  // short sections join the next, and very long ones are cut
  const joined = [];
  for (const c of kept) {
    const size = c.blocks.reduce((n, b) => n + words(b), 0);
    const last = joined[joined.length - 1];
    if (last && last.size < MIN_CHAPTER) {
      last.blocks.push(...(c.t ? [{ h: 9, text: c.t }] : []), ...c.blocks);
      last.t = last.t || c.t;
      last.size += size;
    } else joined.push({ ...c, size });
  }
  const out = [];
  for (const c of joined) {
    if (!c.size) continue;
    const name = c.t || (level || c.size <= MAX_CHAPTER ? (out.length ? `Part ${out.length + 1}` : 'Opening pages') : 'Part');
    if (c.size <= MAX_CHAPTER) { out.push({ t: name, blocks: c.blocks }); continue; }
    let part = [];
    let size = 0;
    let n = 1;
    for (const b of c.blocks) {
      part.push(b);
      size += words(b);
      if (size >= MAX_CHAPTER * 0.7) {
        out.push({ t: `${name} (${n++})`, blocks: part });
        part = [];
        size = 0;
      }
    }
    if (part.length) out.push({ t: n > 1 ? `${name} (${n})` : name, blocks: part });
  }
  return out.length ? out : [{ t: bookTitle, blocks }];
}

const htmlOf = (blocks) => blocks.map(b => (b.html ? `<p>${b.html}</p>` : `<h3>${b.text}</h3>`)).join('');

function writeBook(meta, blocks) {
  const chapters = chaptersOf(blocks, meta.t);
  const total = chapters.reduce((n, c) => n + c.blocks.reduce((m, b) => m + words(b), 0), 0);
  if (total < 2000) return null;
  const dir = path.join(OUT, meta.id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const ch = chapters.map((c, i) => {
    const html = htmlOf(c.blocks);
    fs.writeFileSync(path.join(dir, `${i + 1}.json`), JSON.stringify({ t: c.t, html, src: meta.src }));
    return { t: c.t, n: textOf(html).length };
  });
  fs.writeFileSync(path.join(dir, 'book.json'), JSON.stringify({ id: meta.id, t: meta.t, a: meta.a, by: meta.by || '', cat: meta.cat, sec: meta.sec || '', src: meta.src, pd: meta.pd, ch }));
  return { t: meta.t, a: meta.a, by: meta.by || '', cat: meta.cat, chapters: ch.length, total };
}

// ---------- the books ----------
function chosenFromGutenberg() {
  const csv = path.join(ROOT, 'data', 'library', '.raw', 'pg_catalog.csv');
  if (!fs.existsSync(csv)) throw new Error('first: curl https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv into data/library/.raw/');
  const rows = C.parseCsv(fs.readFileSync(csv, 'utf8'));
  const out = [];
  for (const r of rows) {
    const n = Number(r['Text#']);
    let shelf = EXTRA[n] || C.shelfOf(r) || C.otherShelfOf(r);
    if (!shelf || DROP.has(n) || /Expositor's Bible: Index/i.test(r.Title)) continue;
    // whatever a catalog says, these are books on the Bible
    if (/Expositor's Bible|Expositions of Holy Scripture/i.test(r.Title)) shelf = 'free-bible';
    if (EXTRA[n] && !C.outOfCopyright(r)) continue;
    const named = C.people(r.Authors);
    const authors = named.filter(p => !/translator|editor|illustrator|contributor|commentator|annotator/i.test(p.role));
    const others = named.filter(p => /translator|editor/i.test(p.role));
    out.push({
      n,
      id: `free-pg${n}`,
      t: C.cleanTitle(r.Title),
      a: (authors.length ? authors : named).map(p => C.displayName(p.name)).join(', '),
      by: others.length ? `${/translator/i.test(others[0].role) ? 'tr.' : 'ed.'} ${others.map(p => C.displayName(p.name)).join(', ')}` : '',
      cat: shelf,
      src: `https://www.gutenberg.org/ebooks/${n}`,
      pd: named.map(p => `${C.displayName(p.name)} (d. ${p.death < 0 ? `${-p.death} BC` : p.death})`).join('; '),
    });
  }
  return out;
}

async function main() {
  const books = {};
  const left = [];
  const pg = chosenFromGutenberg();
  const coptic = COPTIC.map(b => ({ ...b, cat: 'free-coptic', src: b.ia ? `https://archive.org/details/${b.ia}` : b.url }));
  console.log(`chosen: ${pg.length} from Project Gutenberg, ${coptic.length} on the Coptic Church and the East`);
  if (PLAN) return;

  for (const b of coptic) {
    if (ONLY && ONLY !== b.id) continue;
    const raw = await fetchRaw(b.ia ? `https://archive.org/download/${b.ia}/${b.ia}_djvu.txt` : b.url, `${b.id}.${b.ia ? 'txt' : 'html'}`);
    if (!raw) { left.push(`${b.id}: not downloaded`); continue; }
    const made = writeBook(b, b.ia ? blocksOfScan(raw) : blocksOf(raw));
    if (made) { books[b.id] = made; console.log(`  ${b.id}: ${made.chapters} chapters, ${Math.round(made.total / 1000)}k`); } else left.push(`${b.id}: too little text`);
  }
  let done = 0;
  for (const b of pg) {
    if (ONLY && ONLY !== `pg${b.n}`) continue;
    const raw = (await fetchRaw(`https://www.gutenberg.org/cache/epub/${b.n}/pg${b.n}-images.html`, `pg${b.n}.html`)) || (await fetchRaw(`https://www.gutenberg.org/cache/epub/${b.n}/pg${b.n}.html`, `pg${b.n}.html`));
    if (!raw) { left.push(`${b.id}: not downloaded`); continue; }
    if (claimsCopyright(raw)) { left.push(`${b.id}: its notice claims a copyright`); continue; }
    const made = writeBook(b, blocksOf(withoutWrapper(raw)));
    if (made) books[b.id] = made; else left.push(`${b.id}: too little text`);
    if (++done % 20 === 0) console.log(`  ${done} of ${pg.length}`);
  }
  if (ONLY) return;

  // into the catalog: the books already there stay, and this tool's own are replaced
  const f = path.join(OUT, 'catalog.json');
  const cat = JSON.parse(fs.readFileSync(f, 'utf8'));
  cat.categories = cat.categories.filter(k => !k.id.startsWith('free-'));
  for (const id of Object.keys(cat.books)) if (id.startsWith('free-')) delete cat.books[id];
  const order = (a, b) => books[a].t.localeCompare(books[b].t);
  for (const k of CATEGORIES) {
    const ids = Object.keys(books).filter(id => books[id].cat === k.id);
    if (!ids.length) continue;
    const secs = new Map();
    for (const id of ids) {
      const known = coptic.find(b => b.id === id);
      const sec = (known && known.sec) || '';
      if (!secs.has(sec)) secs.set(sec, []);
      secs.get(sec).push(id);
    }
    cat.categories.push({ id: k.id, title: k.title, note: NOTE, sections: [...secs].map(([title, list]) => ({ title, books: list.sort(order) })) });
  }
  for (const [id, b] of Object.entries(books)) cat.books[id] = { t: b.t, a: b.a, by: b.by, cat: b.cat, chapters: b.chapters };
  fs.writeFileSync(f, JSON.stringify(cat));
  const size = Object.values(books).reduce((n, b) => n + b.total, 0);
  console.log(`done: ${Object.keys(books).length} books, ${Math.round(size / 1e6)} MB of text`);
  if (left.length) console.log('left out:\n  ' + left.join('\n  '));
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { blocksOf, blocksOfScan, chaptersOf, withoutWrapper, claimsCopyright, chosenFromGutenberg, decode };
