// Builds Fr. Tadros Yacoub Malaty's own English commentaries into the app, chapter by chapter.
// Input : sources/malaty-en-pdf/<BookId>.pdf   (downloaded by tools/fetch-malaty-en.js)
// Output: data/commentary/en/malaty/<BookId>/<chapter>.json  (0 = preface / introduction)
// No AI is involved: the text is the published English edition, split at its chapter headings.
//   node tools/build-malaty-en.js            # all books
//   node tools/build-malaty-en.js Gen John   # some books
//   node tools/build-malaty-en.js --report   # only print what would be built
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PDF_DIR = path.join(ROOT, 'sources', 'malaty-en-pdf');
const OUT = path.join(ROOT, 'data', 'commentary', 'en', 'malaty');
const books = require(path.join(ROOT, 'data', 'books.json'));
const SOURCE_NAME = 'Coptic Treasures Project (English edition)';
const SOURCE_PAGE = 'https://ml.coptic-treasures.com/author-speaker/father-tadros-yakoup-malaty/';

const args = process.argv.slice(2);
const reportOnly = args.includes('--report');
const only = args.filter(a => !a.startsWith('--'));

// ---------- number parsing ----------
const UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12 };
function wordsToNum(words) {
  // words: array of lowercase tokens; returns [value, tokensUsed] or null
  let total = 0, used = 0, any = false;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === 'and' && any) { used++; continue; }
    if (w === 'hundred' && any) { total = (total || 1) * 100; used++; continue; }
    if (w in UNITS) { total += UNITS[w]; used++; any = true; continue; }
    if (w in TENS) { total += TENS[w]; used++; any = true; continue; }
    if (w in ORD && !any) { return [ORD[w], 1]; }
    break;
  }
  return any ? [total, used] : null;
}
function romanToNum(s) {
  if (!/^[IVXLC]+$/.test(s)) return null;
  const v = { I: 1, V: 5, X: 10, L: 50, C: 100 }; let n = 0;
  for (let i = 0; i < s.length; i++) { const a = v[s[i]], b = v[s[i + 1]] || 0; n += a < b ? -a : a; }
  return n > 0 && n <= 150 ? n : null;
}

// Parse a candidate heading line. Returns { n, to, rest } or null.
// Read a number written as digits, Roman numerals or English words at the start of s.
function leadingNumber(s) {
  let d = s.match(/^(\d{1,3})\b\s*(.*)$/s);
  if (d) return { n: +d[1], rest: d[2] };
  const r = s.match(/^([IVXLC]+)\b\s*(.*)$/s);
  if (r && romanToNum(r[1])) return { n: romanToNum(r[1]), rest: r[2] };
  const toks = s.split(/[\s\-–—]+/);
  const w = wordsToNum(toks.map(t => t.toLowerCase().replace(/[^a-z]/g, '')));
  if (!w) return null;
  let consumed = 0, idx = 0;
  while (consumed < w[1] && idx < s.length) {
    const mm = s.slice(idx).match(/^[\s\-–—]*[A-Za-z]+/);
    if (!mm) break; idx += mm[0].length; consumed++;
  }
  return { n: w[0], rest: s.slice(idx) };
}

function parseHeading(text, keyword) {
  const m = text.match(new RegExp(`^\\s*(${keyword})s?\\s*(.*)$`, 'i'));
  if (!m) return null;
  const first = leadingNumber(m[2].trim());
  if (!first) return null;
  let { n, rest } = first, to = null;
  // a range such as "4-11", "5 AND 6", "7 TO 10", "11 & 12", "1 – CHAPTER 11"
  const rg = rest.match(new RegExp(`^\\s*(?:[-–—&]|to|and|through)\\s*(?:(?:${keyword})s?\\s*)?(.*)$`, 'is'));
  if (rg) { const second = leadingNumber(rg[1].trim()); if (second) { to = second.n; rest = second.rest; } }
  rest = rest.trim();
  return { n, to, rest };
}

function isHeadingRest(rest) {
  if (!rest) return true;
  if (/(\.{3,}|\s)\d{1,4}$/.test(rest) && !/^[:\-–—(]/.test(rest)) return false; // ends with a page number
  if (/^[:\-–—.,]/.test(rest)) return rest.length < 120 && !/\s\d{1,4}$/.test(rest);
  if (/^\(/.test(rest)) return rest.length < 80;
  if (/^[a-z]/.test(rest)) return false;                         // sentence continues: "Chapter Sixteen presents ..."
  return rest.length < 90 && rest === rest.toUpperCase();
}

// ---------- PDF reading ----------
let pdfjsPromise = null;
function pdfjs() {
  if (!pdfjsPromise) {
    const p = require.resolve('pdfjs-dist/legacy/build/pdf.mjs');
    pdfjsPromise = import('file:///' + p.replace(/\\/g, '/'));
  }
  return pdfjsPromise;
}

async function readLines(file) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0, isEvalSupported: false }).promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    let cur = null;
    for (const it of tc.items) {
      if (!('str' in it)) continue;
      const y = it.transform[5], x = it.transform[4];
      const size = Math.round(Math.hypot(it.transform[0], it.transform[1]) * 10) / 10;
      if (!cur || Math.abs(cur.y - y) > 2.5) {
        if (cur) lines.push(cur);
        cur = { p, y, x0: x, x1: x + (it.width || 0), size, s: '' };
      }
      if (it.str) {
        // keep a space between items that are visibly apart
        if (cur.s && !/\s$/.test(cur.s) && !/^\s/.test(it.str) && x - cur.x1 > size * 0.15) cur.s += ' ';
        cur.s += it.str;
        cur.x1 = Math.max(cur.x1, x + (it.width || 0));
        cur.x0 = Math.min(cur.x0, x);
        if (it.str.trim()) cur.size = Math.max(cur.size, size);
      }
    }
    if (cur) lines.push(cur);
    page.cleanup();
  }
  await doc.destroy();
  for (const l of lines) l.s = l.s.replace(/\s+/g, ' ').replace(/‐/g, '-').trim();
  return { lines: lines.filter(l => l.s), pages: doc.numPages };
}

function mode(values) {
  const c = new Map(); for (const v of values) c.set(v, (c.get(v) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

// Remove the footnotes printed at the bottom of each page (the patristic references such as
// "In Gen. 121." or "Cain and Abel, 1:7."), which would otherwise land in the middle of a sentence.
// A footnote block starts with a small bare note number and is followed only by text smaller than the
// page's own text, down to the end of the page. Sizes are compared with each page's own text size,
// because some volumes change the size of their body text part-way through.
const PRESENTATION_FORMS = /[ﭐ-﷿ﹰ-﻿]/g;
function dropFootnotes(lines) {
  const byPage = new Map();
  lines.forEach((l, i) => { if (!byPage.has(l.p)) byPage.set(l.p, []); byPage.get(l.p).push(i); });
  const drop = new Set();
  const isMark = (l) => /^\s*\d{1,3}\s*\.?\s*$/.test(l.s);
  for (const idx of byPage.values()) {
    const text = idx.map(i => lines[i]).filter(l => l.s.length > 40 && !/coptic-treasures/i.test(l.s));
    if (!text.length) continue;
    const body = mode(text.map(l => l.size));
    const real = idx.filter(i => !/coptic-treasures/i.test(lines[i].s));
    // the footnote block: the earliest small note number after which every line is smaller than the page's text
    let start = -1;
    for (let k = real.length - 1; k >= 0; k--) {
      const l = lines[real[k]];
      if (l.size >= body - 0.5 && !isMark(l)) break;      // reached the page's own text
      if (isMark(l) && l.size < body - 1) start = k;
    }
    if (start >= 0) for (let k = start; k < real.length; k++) drop.add(real[k]);
    // note numbers left between lines of text (superscripts that fell on their own line)
    for (const i of real) if (isMark(lines[i]) && lines[i].size < body - 1) drop.add(i);
  }
  return lines.filter((l, i) => {
    if (drop.has(i)) return false;
    // references written in Arabic presentation forms (unreadable in this text) are footnote debris
    const pf = (l.s.match(PRESENTATION_FORMS) || []).length;
    return !(pf >= 3 && pf / l.s.replace(/\s/g, '').length > 0.4);
  });
}

// Remove watermarks, page numbers and running headers/footers.
function cleanLines(lines, pages) {
  const perText = new Map();
  for (const l of lines) {
    const k = l.s.toLowerCase().replace(/\d+/g, '#');
    if (!perText.has(k)) perText.set(k, new Set());
    perText.get(k).add(l.p);
  }
  return lines.filter(l => {
    if (/coptic-treasures\.com/i.test(l.s)) return false;
    if (/^[-–—\s]*\d{1,4}[-–—\s]*$/.test(l.s)) return false;            // page number
    if (/^page \d+( of \d+)?$/i.test(l.s)) return false;
    const k = l.s.toLowerCase().replace(/\d+/g, '#');
    const repeated = pages > 8 && perText.get(k).size > Math.max(4, pages * 0.25) && l.s.length < 90;
    if (!repeated) return true;
    // A repeated "Chapter N" line is kept (marked) because it may also be the real heading of chapter N;
    // repeated lines that are not chosen as chapter headings are dropped from the text later.
    if (/^\s*(chapters?|psalms?)\s*[\dIVXL]/i.test(l.s)) { l.rep = true; return true; }
    return false; // running header / footer
  });
}

// ---------- chapter detection ----------
function findChapters(lines, book) {
  const keyword = book.id === 'Ps' ? 'psalm' : 'chapter';
  const body = mode(lines.filter(l => l.s.length > 40).map(l => l.size)) || 12;
  const cands = [];
  lines.forEach((l, i) => {
    const h = parseHeading(l.s, keyword);
    if (!h || !h.n || h.n > book.chapters) return;
    if (!isHeadingRest(h.rest)) return;
    if (h.to && (h.to <= h.n || h.to > book.chapters)) h.to = null;
    const big = l.size >= body + 1;
    const upper = /^[A-Z\s\d\-–—:IVXLC]+$/.test(l.s.split(/[:\-–—(]/)[0]);
    const alone = l.s.length < 60;
    if (!big && !upper && !alone) return;
    // TOC lines have little text after them before the next candidate; scored below
    // wide ranges ("CHAPTERS 1 TO 8", "PSALM 1 - PSALM 10") are volume or part titles: prefer the real chapter heading after them
    const wide = (h.to && h.to - h.n > 3 ? -6 : 0) + (l.rep ? -3 : 0);
    cands.push({ i, n: h.n, to: h.to, rest: h.rest, size: l.size, big, score: (big ? 3 : 0) + (upper ? 1 : 0) + (alone ? 1 : 0) + wide });
  });
  // text volume following each candidate (until next candidate) to penalise table-of-contents entries
  for (let k = 0; k < cands.length; k++) {
    const end = k + 1 < cands.length ? cands[k + 1].i : lines.length;
    let chars = 0; for (let j = cands[k].i + 1; j < end; j++) chars += lines[j].s.length;
    cands[k].follow = chars;
    if (chars < 150) cands[k].score -= 4;
    if (chars < 400) cands[k].score -= 30; // contents lists and back-to-back range titles are never chapter starts
  }
  if (process.env.DEBUG_CANDS) for (const c of cands) console.log(`  cand ${c.n}${c.to ? "-" + c.to : ""} p${lines[c.i].p} size${c.size} body${body} follow${c.follow} score${c.score} :: ${lines[c.i].s.slice(0, 50)}`);
  // Best strictly-increasing chain by chapter number (weighted longest increasing subsequence).
  const best = new Array(cands.length).fill(0), prev = new Array(cands.length).fill(-1);
  for (let a = 0; a < cands.length; a++) {
    best[a] = 10 + cands[a].score;
    for (let b = 0; b < a; b++) {
      if (cands[b].n < cands[a].n && best[b] + 10 + cands[a].score > best[a]) {
        best[a] = best[b] + 10 + cands[a].score; prev[a] = b;
      }
    }
  }
  let end = -1, bestVal = -Infinity;
  for (let a = 0; a < cands.length; a++) if (best[a] > bestVal) { bestVal = best[a]; end = a; }
  const chain = [];
  for (let a = end; a >= 0; a = prev[a]) chain.unshift(cands[a]);
  // a range heading followed by a heading inside that range ("CHAPTERS 11 & 12" then "CHAPTER 12") stops before it
  chain.forEach((c, k) => { const nx = chain[k + 1]; if (c.to && nx && c.to >= nx.n) c.to = nx.n - 1 > c.n ? nx.n - 1 : null; });
  return { chain, body };
}

// ---------- HTML building ----------
function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

function toHtml(lines, body) {
  if (!lines.length) return { html: '', text: '' };
  const right = mode(lines.filter(l => l.size <= body + 0.5 && l.s.length > 50).map(l => Math.round(l.x1 / 4) * 4)) || Math.max(...lines.map(l => l.x1));
  const left = mode(lines.filter(l => l.size <= body + 0.5).map(l => Math.round(l.x0 / 4) * 4)) || 0;
  const blocks = []; let para = null;
  const flush = () => { if (para && para.trim()) blocks.push({ t: 'p', s: para.trim() }); para = null; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const letters = l.s.replace(/[^A-Za-z]/g, '');
    const capsLine = letters.length >= 4 && letters === letters.toUpperCase() && l.s.length < 90 && !/^[“"‘(]/.test(l.s);
    const isHead = (l.size >= body + 1 && l.s.length < 140) || capsLine;
    if (isHead) {
      flush();
      const lastH = blocks[blocks.length - 1];
      if (lastH && lastH.t === 'h' && lastH.p === l.p && lastH.size === l.size && l.size >= body + 1 && !/[.!?:]$/.test(lastH.s)) lastH.s += ' ' + l.s; // multi-line heading
      else blocks.push({ t: 'h', s: l.s, p: l.p, size: l.size });
      continue;
    }
    const startsNew = /^([+•●▪◦*]|\d{1,2}[.)]\s|[a-h][.)]\s|[“"]?[A-Z][^.]{0,60}:$)/.test(l.s) || (l.x0 - left > 14);
    if (para === null || startsNew) { flush(); para = l.s; }
    else if (/-$/.test(para) && !/\s-$/.test(para)) para = para.slice(0, -1) + l.s;
    else para += ' ' + l.s;
    // end the paragraph when the line stops well short of the right margin (last line of a paragraph)
    if (l.x1 < right - 40 && /[.!?:”"’)\]]$/.test(l.s)) flush();
  }
  flush();
  const html = blocks.map(b => {
    if (b.t === 'h') return `<h3>${esc(b.s)}</h3>`;
    const short = b.s.length < 90 && /:$/.test(b.s);
    return short ? `<p><b>${esc(b.s)}</b></p>` : `<p>${esc(b.s)}</p>`;
  }).join('\n');
  const text = blocks.map(b => b.s).join('\n');
  return { html, text };
}

async function buildBook(book) {
  const file = path.join(PDF_DIR, `${book.id}.pdf`);
  if (!fs.existsSync(file)) return null;
  const { lines: raw, pages } = await readLines(file);
  const lines = cleanLines(dropFootnotes(raw), pages);
  const { chain, body } = findChapters(lines, book);
  // Cut off a trailing table of contents (only after the last chapter heading).
  const isContents = (t) => /^(table of )?contents[.:]?$/i.test(t) || /^index[.:]?$/i.test(t);
  let stop = lines.length;
  const lastHead = chain.length ? chain[chain.length - 1].i : 0;
  for (let i = lastHead + 1; i < lines.length; i++) if (isContents(lines[i].s)) { stop = i; break; }
  for (const c of chain) lines[c.i].head = true;
  const keep = (l) => !l.rep || l.head; // drop running "Chapter N" page headers
  const segs = [];
  if (!chain.length && book.chapters === 1) {
    // one-chapter books (Obadiah, Philemon, 2-3 John, Jude) have no chapter heading: the whole commentary is chapter 1
    segs.push({ ch: 1, lines: lines.slice(0, stop).filter(keep) });
  } else if (chain.length) {
    // introduction = text before the first chapter heading (skips title/TOC pages naturally by length)
    const introLines = lines.slice(0, chain[0].i).filter(keep);
    const introChars = introLines.reduce((a, l) => a + l.s.length, 0);
    if (introChars > 600) segs.push({ ch: 0, lines: introLines });
    chain.forEach((c, k) => {
      const end = k + 1 < chain.length ? chain[k + 1].i : stop;
      let segLines = lines.slice(c.i, Math.max(c.i + 1, end)).filter(keep);
      // a contents list printed at the end of a volume ends the section
      const cut = segLines.findIndex((l, j) => j > 5 && isContents(l.s));
      if (cut > 0) segLines = segLines.slice(0, cut);
      segs.push({ ch: c.n, to: c.to, lines: segLines });
    });
  }
  // A section whose heading names one chapter but is followed directly by a later chapter's heading
  // (e.g. "CHAPTER 25" then "CHAPTER 27") covers the chapters in between too: the edition comments on
  // them together. Those chapters show this section with a note, instead of nothing.
  const chapterSegs = segs.filter(s => s.ch > 0);
  chapterSegs.forEach((s, k) => {
    const next = chapterSegs[k + 1];
    const last = s.to || s.ch;
    // only between two found headings, and only across a short gap; the last section is never stretched,
    // because several English volumes cover only the first part of a book
    if (!next) {
      // the final section may cover the last few chapters together, but only when it is clearly
      // longer than a normal chapter section (otherwise the volume simply stops early)
      const sizes = chapterSegs.map(x => x.lines.reduce((a, l) => a + l.s.length, 0)).sort((a, b) => a - b);
      const median = sizes[Math.floor(sizes.length / 2)] || 0;
      const mine = s.lines.reduce((a, l) => a + l.s.length, 0);
      if (book.chapters > last && book.chapters - last <= 5 && mine >= 2 * median) s.inferredTo = book.chapters;
      return;
    }
    const until = next.ch - 1;
    if (until > last && until - last <= 8) s.inferredTo = until;
  });
  const out = [];
  for (const s of segs) {
    const { html, text } = toHtml(s.lines, body);
    if (text.length < 200) continue;
    const to = s.inferredTo || s.to;
    const chapters = to ? Array.from({ length: to - s.ch + 1 }, (_, i) => s.ch + i) : [s.ch];
    for (const ch of chapters) out.push({ ch, html, text, range: to ? `${s.ch}-${to}` : null, inferred: Boolean(s.inferredTo) });
  }
  const have = new Set(out.map(o => o.ch));
  const missing = [];
  for (let c = 1; c <= book.chapters; c++) if (!have.has(c)) missing.push(c);
  const inferred = [...new Set(out.filter(o => o.inferred).map(o => o.range))];
  if (process.env.DEBUG_CHAIN) for (const c of chain) console.log(`  ${c.n}${c.to ? "-" + c.to : ""} p${lines[c.i].p} size${c.size} follow${c.follow} score${c.score} :: ${lines[c.i].s.slice(0, 60)}`);
  return { pages, body, chain: chain.map(c => c.to ? `${c.n}-${c.to}` : String(c.n)), records: out, missing, inferred };
}

(async () => {
  const list = books.filter(b => fs.existsSync(path.join(PDF_DIR, `${b.id}.pdf`)) && (!only.length || only.includes(b.id)));
  const summary = [];
  for (const book of list) {
    try {
      const r = await buildBook(book);
      if (!r) continue;
      const own = new Set(r.records.filter(x => x.ch > 0 && !x.inferred).map(x => x.ch)).size;
      const shared = new Set(r.records.filter(x => x.ch > 0 && x.inferred).map(x => x.ch)).size;
      summary.push(`${book.id.padEnd(6)} ${String(own + shared).padStart(3)}/${book.chapters}${r.records.some(x => x.ch === 0) ? ' +intro' : '       '}  own headings ${own}${r.inferred.length ? '  grouped: ' + r.inferred.join(' ') : ''}${r.missing.length ? '  MISSING: ' + r.missing.join(',') : ''}`);
      if (reportOnly) continue;
      const dir = path.join(OUT, book.id);
      // chapters filled from other English volumes by tools/pdf/build_malaty_en.py (they carry `tool`) are kept
      const kept = new Set();
      fs.mkdirSync(dir, { recursive: true });
      for (const f of fs.readdirSync(dir)) {
        let rec = null;
        try { rec = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch {}
        if (rec && rec.tool) kept.add(rec.chapter); else fs.rmSync(path.join(dir, f), { force: true });
      }
      for (const rec of r.records) {
        if (kept.has(rec.ch)) continue;
        fs.writeFileSync(path.join(dir, `${rec.ch}.json`), JSON.stringify({
          book: book.id, chapter: rec.ch, author: 'malaty', authorName: 'Fr. Tadros Yacoub Malaty', lang: 'en',
          source: SOURCE_PAGE, sourceName: SOURCE_NAME, range: rec.range, inferredRange: rec.inferred, html: rec.html, text: rec.text,
        }));
      }
    } catch (e) { summary.push(`${book.id}: ERROR ${e.message}`); }
  }
  console.log(summary.join('\n'));
})();
