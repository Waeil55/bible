// Adds a verse index to Fr. Malaty's English chapters (data/commentary/en/malaty/<Book>/<n>.json),
// so the app can show the explanation of a single verse. No AI: it reads the structure of the edition.
//  1. The chapter outline at the top ("4- Peter's sermon 14 – 36", "2. Apostolic peace vs. 4 - 6")
//     gives each numbered section a verse range; the matching section heading in the body
//     ("4- PETER'S SERMON") is where that range starts.
//  2. Quoted verses that end with their verse number, e.g. “...” (3)  or  “...” [4]  or (Acts 2: 1),
//     mark where the explanation of that verse starts.
//   node tools/index-en-verses.js          # all books
//   node tools/index-en-verses.js Gen Acts
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'data', 'commentary', 'en', 'malaty');
const books = require(path.join(ROOT, 'data', 'books.json'));
const { getChapter } = require(path.join(ROOT, 'lib', 'bible'));
const { EN_ABBR } = require(path.join(ROOT, 'lib', 'refs'));
const only = process.argv.slice(2);

const plain = (h) => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const range = (a, b) => { const out = []; for (let i = a; i <= Math.max(a, b); i++) out.push(i); return out; };

function indexChapter(rec, book, verseCount) {
  const blocks = [...rec.html.matchAll(/<(p|h3)>[\s\S]*?<\/\1>/g)].map(m => ({ at: m.index, t: plain(m[0]) }));
  const entries = [];
  const valid = (n) => n >= 1 && n <= verseCount;

  // 1. outline -> section headings
  const outline = new Map(); let lastOutline = -1;
  const OUT_RE = /^(\d{1,2})\s*[-.)]\s*(.+?)\s*(?:\bvs?\.?|\bverses?)?\s*\[?(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\]?\s*\.?$/i;
  for (let i = 0; i < Math.min(blocks.length, 60); i++) {
    const m = blocks[i].t.match(OUT_RE);
    if (!m || blocks[i].t.length > 140) continue;
    const k = +m[1], a = +m[3], b = m[4] ? +m[4] : a;
    if (!valid(a) || !valid(b) || b < a || outline.has(k)) continue;
    // titles must be text, and the outline numbers must start near 1
    if (!/[A-Za-z]{3}/.test(m[2]) || (outline.size === 0 && k > 2)) continue;
    outline.set(k, range(a, b)); lastOutline = i;
  }
  if (outline.size >= 2) {
    let nextK = Math.min(...outline.keys());
    for (let i = lastOutline + 1; i < blocks.length && outline.has(nextK); i++) {
      const m = blocks[i].t.match(/^(\d{1,2})\s*[-.)]\s*(.{3,})$/);
      if (!m || +m[1] !== nextK || blocks[i].t.length > 160) continue;
      const title = m[2].replace(/[^A-Za-z]/g, '');
      // section headings are written in capitals, or repeat the outline title
      if (title !== title.toUpperCase() && blocks[i].t.length > 80) continue;
      entries.push({ at: blocks[i].at, v: outline.get(nextK), how: 'outline' });
      nextK++;
    }
  }

  // 2. quoted verses ending with their number
  const abbr = (EN_ABBR[book.id] || []).map(s => s.replace(/\s+/g, '\\s*'));
  const own = abbr.length ? new RegExp(`\\((?:${abbr.join('|')})\\.?\\s*${rec.chapter}\\s*[:.]\\s*(\\d{1,3})(?:\\s*[-–,]\\s*(\\d{1,3}))?\\)\\s*\\.?$`, 'i') : null;
  for (const b of blocks) {
    if (!/^[“"‘'«]/.test(b.t)) continue;
    let m = b.t.match(/[”"’'»]\s*[.,]?\s*[\(\[](?:vs?\.?\s*)?(\d{1,3})(?:\s*[-–,]\s*(\d{1,3}))?[\)\]]\s*[.:]?$/);
    if (!m && own) m = b.t.match(own);
    if (!m) continue;
    const a = +m[1], z = m[2] ? +m[2] : a;
    if (!valid(a) || !valid(z) || z < a) continue;
    entries.push({ at: b.at, v: range(a, z), how: 'quote' });
  }

  entries.sort((x, y) => x.at - y.at);
  // merge entries at the same offset
  const merged = [];
  for (const e of entries) {
    const prev = merged[merged.length - 1];
    if (prev && prev.at === e.at) { for (const v of e.v) if (!prev.v.includes(v)) prev.v.push(v); }
    else merged.push({ at: e.at, v: [...e.v] });
  }
  return merged;
}

const report = [];
for (const book of books) {
  if (only.length && !only.includes(book.id)) continue;
  const bdir = path.join(DIR, book.id);
  if (!fs.existsSync(bdir)) continue;
  let chapters = 0, covered = 0, verses = 0;
  for (const f of fs.readdirSync(bdir)) {
    const n = +f.slice(0, -5);
    if (!n) continue;
    const file = path.join(bdir, f);
    const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
    const ch = getChapter(book.id, n);
    if (!ch) continue;
    const vc = ch.verses.length;
    const idx = indexChapter(rec, book, vc);
    // a verse counts as covered when an index entry names it
    const named = new Set(idx.flatMap(e => e.v));
    chapters++; verses += vc; covered += named.size;
    if (idx.length) rec.verseIndex = idx; else delete rec.verseIndex;
    fs.writeFileSync(file, JSON.stringify(rec));
  }
  report.push(`${book.id.padEnd(6)} ${String(Math.round(100 * covered / Math.max(1, verses))).padStart(3)}% of verses indexed (${chapters} chapters)`);
}
console.log(report.join('\n'));
