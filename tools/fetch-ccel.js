// Adds St. John Chrysostom's homilies on the Gospels and the Epistles to the English Library, from the Christian
// Classics Ethereal Library's plain-text editions of Schaff's Nicene and Post-Nicene Fathers (public domain:
// New York, Christian Literature Publishing Co., 1886-1889). One book per work, one chapter per homily, each keeping
// the address of its volume on ccel.org. The footnotes and their markers are left out. (A few homilies have no heading
// of their own in these editions, e.g. Matthew LIII, LIV, LVIII and LXXIX: they stay joined to the one before.)
//   node tools/fetch-ccel.js            downloads what is missing (kept in data/library/.raw/ccel, not in git)
//   node tools/fetch-ccel.js --offline  rebuilds from the downloaded volumes
// Writes data/library/en/<id>/book.json and <n>.json, and adds the books to data/library/en/catalog.json under
// "Nicene and Post-Nicene Fathers" (run again after tools/fetch-library.js, which rewrites the catalog).
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const LIB = path.join(ROOT, 'data', 'library', 'en');
const RAW = path.join(ROOT, 'data', 'library', '.raw', 'ccel');
const OFFLINE = process.argv.includes('--offline');
const AUTHOR = 'St. John Chrysostom';
const SECTION = 'St. John Chrysostom: Homilies on Holy Scripture';

// each volume and the works in it, in order: a work begins where its headings start again at I
const VOLUMES = [
  ['npnf110', [['matthew', 'Homilies on the Gospel of St. Matthew']]],
  ['npnf114', [['john', 'Homilies on the Gospel of St. John'], ['hebrews', 'Homilies on the Epistle to the Hebrews']]],
  ['npnf111', [['acts', 'Homilies on the Acts of the Apostles'], ['romans', 'Homilies on the Epistle to the Romans']]],
  ['npnf112', [['1cor', 'Homilies on the First Epistle to the Corinthians'], ['2cor', 'Homilies on the Second Epistle to the Corinthians']]],
  ['npnf113', [
    ['galatians', 'Commentary on the Epistle to the Galatians', 'Chapter'],
    ['ephesians', 'Homilies on the Epistle to the Ephesians'],
    ['philippians', 'Homilies on the Epistle to the Philippians'],
    ['colossians', 'Homilies on the Epistle to the Colossians'],
    ['1thess', 'Homilies on the First Epistle to the Thessalonians'],
    ['2thess', 'Homilies on the Second Epistle to the Thessalonians'],
    ['1tim', 'Homilies on the First Epistle to Timothy'],
    ['2tim', 'Homilies on the Second Epistle to Timothy'],
    ['titus', 'Homilies on the Epistle to Titus'],
    ['philemon', 'Homilies on the Epistle to Philemon'],
  ]],
];

const roman = (r) => { const m = { I: 1, V: 5, X: 10, L: 50, C: 100 }; let n = 0; for (let i = 0; i < r.length; i++) { const a = m[r[i]], b = m[r[i + 1]] || 0; n += a < b ? -a : a; } return n; };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function volumeText(vol) {
  const file = path.join(RAW, vol + '.txt');
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  if (OFFLINE) throw new Error(`${vol} has not been downloaded`);
  const res = await fetch(`https://www.ccel.org/ccel/s/schaff/${vol}/cache/${vol}.txt`, { headers: { 'User-Agent': 'AgapeBibleApp/1.0 (library import)' } });
  if (!res.ok) throw new Error(`${vol}: HTTP ${res.status}`);
  const text = await res.text();
  fs.mkdirSync(RAW, { recursive: true });
  fs.writeFileSync(file, text);
  return text;
}

/** The paragraphs of a homily as light HTML: wrapped lines joined, footnote markers and footnotes left out. */
function homilyHtml(lines) {
  const paras = [];
  let cur = [];
  const flush = () => { if (cur.length) paras.push(cur.join(' ')); cur = []; };
  for (const l of lines) { if (!l.trim()) flush(); else cur.push(l.trim()); }
  flush();
  const out = [];
  for (const p of paras) {
    // the footnotes come after the text, each paragraph starting with its number: the text ends there
    if (/^\[\d+\]/.test(p)) break;
    if (/^-{6,}$/.test(p)) continue;
    const clean = p.replace(/\s*\[\d+\]/g, '').replace(/\s{2,}/g, ' ').replace(/--/g, '—').trim();
    if (clean) out.push(`<p>${esc(clean)}</p>`);
  }
  return out;
}

async function main() {
  const catalog = JSON.parse(fs.readFileSync(path.join(LIB, 'catalog.json'), 'utf8'));
  const made = [];
  for (const [vol, works] of VOLUMES) {
    const lines = (await volumeText(vol)).replace(/\r/g, '').split('\n');
    const end = lines.findIndex((l) => /^\s*Indexes\s*$/.test(l));
    const last = end > 0 ? end : lines.length;
    // the headings ("Homily IV." / "Chapter II." on a line of their own), and the works they belong to
    let w = -1;
    const heads = [];
    for (let i = 0; i < last; i++) {
      // (a footnote's number may follow the heading: "Homily XX. [883]")
      const m = lines[i].match(/^\s{2,}(Homily|Chapter) ([IVXLC]+)\.(?:\s*\[\d+\])?\s*$/);
      if (!m) continue;
      const n = roman(m[2]);
      const next = works[w + 1];
      if (n === 1 && next && m[1] === (next[2] || 'Homily')) w++;
      else if (w < 0 || m[1] !== (works[w][2] || 'Homily')) continue;
      heads.push({ line: i, n, kind: m[1], work: w });
    }
    works.forEach(([key, title], wi) => {
      const hs = heads.filter((h) => h.work === wi);
      const gaps = hs.filter((h, i) => h.n !== i + 1).map((h) => h.n);
      const ch = [];
      const id = `ccel-chrysostom-${key}`;
      fs.mkdirSync(path.join(LIB, id), { recursive: true });
      hs.forEach((h, i) => {
        // the homily: to the section's closing line (or the next heading)
        const stop = Math.min(heads.find((x) => x.line > h.line)?.line ?? last, ...lines.slice(h.line + 1, last).map((l, k) => (/^\s*_{10,}\s*$/.test(l) ? h.line + 1 + k : Infinity)));
        const body = homilyHtml(lines.slice(h.line + 1, stop));
        // its title: "Homily IV", with the verses it opens on when its first line names them ("Matt. I. 22, 23")
        const first = body[0] ? body[0].replace(/<[^>]+>/g, '') : '';
        const verses = first.length < 60 && /\d/.test(first) && /^[1-3]?\s?[A-Z][a-z]+\.?\s/.test(first) ? first : '';
        const t = `${h.kind} ${lines[h.line].trim().replace(/\.$/, '').split(' ')[1]}${verses ? ` · ${verses.replace(/\.$/, '')}` : ''}`;
        const html = body.slice(verses ? 1 : 0).join('');
        ch.push({ t, n: html.length });
        fs.writeFileSync(path.join(LIB, id, `${i + 1}.json`), JSON.stringify({ t, html: (verses ? `<p><b>${esc(verses)}</b></p>` : '') + html, src: `https://www.ccel.org/ccel/schaff/${vol}.html` }));
      });
      fs.writeFileSync(path.join(LIB, id, 'book.json'), JSON.stringify({ id, t: title, a: AUTHOR, by: '', cat: 'nicene', sec: SECTION, src: `https://www.ccel.org/ccel/schaff/${vol}.html`, ch }));
      catalog.books[id] = { t: title, a: AUTHOR, by: '', cat: 'nicene', chapters: ch.length };
      made.push(id);
      console.log(`${id}: ${ch.length} ${hs[0] && hs[0].kind === 'Chapter' ? 'chapters' : 'homilies'}${gaps.length ? ` (numbers out of order: ${gaps.join(', ')})` : ''}, ${Math.round(ch.reduce((s, c) => s + c.n, 0) / 1024)} KB`);
    });
  }
  // the section in the Fathers' category, after the other Nicene volumes
  const cat = catalog.categories.find((c) => c.id === 'nicene');
  if (!cat) throw new Error('no "nicene" category in the catalog');
  cat.sections = cat.sections.filter((s) => s.title !== SECTION);
  cat.sections.push({ title: SECTION, books: made });
  fs.writeFileSync(path.join(LIB, 'catalog.json'), JSON.stringify(catalog));
  console.log(`catalog: ${made.length} books in "${SECTION}"`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
