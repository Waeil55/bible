// Checking an AI answer's Bible references and quotations against the Bible text before the reader sees them.
// For every reference ("John 3:16", "(يو 3: 16)", "Matt. 5:3-5"):
//   - a book, chapter or verse that does not exist: the reference is taken out (or put right, when the words quoted
//     with it are a verse found elsewhere);
//   - words quoted with it (“…” or «…») that are not that verse: put right to the verse's own words (or to the right
//     reference, when they are another verse word for word);
// and an answer is kept in one language (an Arabic answer without Latin words, an English one without Arabic).
// Works through the same source as lib/answer.js (chapter(), verses()), so on the server and on the static site.
const { books } = require('./bible');
const { AR_ABBR, EN_ABBR } = require('./refs');
const Q = require('./question');

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let names = null; // [{ id, re }] longest names first
function nameList() {
  if (names) return names;
  const all = [];
  for (const b of books) {
    for (const n of new Set([...(AR_ABBR[b.id] || []), ...(EN_ABBR[b.id] || []), b.en, b.ar].filter(Boolean))) all.push({ id: b.id, n });
    if (/^\d/.test(b.en)) all.push({ id: b.id, n: `${{ 1: 'First', 2: 'Second', 3: 'Third' }[b.en[0]]} ${b.en.slice(2)}` });
  }
  all.sort((x, y) => y.n.length - x.n.length);
  names = all;
  return names;
}
let refRe = null;
function referenceRe() {
  if (refRe) return refRe;
  const alt = nameList().map(x => esc(x.n).replace(/ /g, '\\s?')).join('|');
  // name, chapter, ":" verse, optional "-" last verse; Arabic writes "يو 3: 16"
  refRe = new RegExp(`(^|[\\s(\\[،,;:—–-])(${alt})\\.?\\s*(\\d{1,3})\\s*[:：]\\s*(\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3}))?`, 'giu');
  return refRe;
}
function bookOf(name) {
  const n = name.toLowerCase().replace(/\s+/g, ' ');
  const hit = nameList().find(x => x.n.toLowerCase().replace(/\s+/g, ' ') === n || x.n.toLowerCase().replace(/\s/g, '') === n.replace(/\s/g, ''));
  return hit ? hit.id : null;
}
const bookName = (id, L) => { const b = books.find(x => x.id === id); return b ? b[L] : id; };
const refText = (b, c, v, v2, L) => `${bookName(b, L)} ${c}${L === 'ar' ? ': ' : ':'}${v}${v2 && v2 !== v ? '-' + v2 : ''}`;

// The references in a text: [{ at, end, book, chapter, v1, v2, raw }] (at/end: where the reference itself is)
function referencesIn(text) {
  const out = [];
  for (const m of text.matchAll(referenceRe())) {
    const book = bookOf(m[2]); if (!book) continue;
    const at = m.index + m[1].length;
    out.push({ at, end: m.index + m[0].length, book, chapter: Number(m[3]), v1: Number(m[4]), v2: m[5] ? Number(m[5]) : Number(m[4]), raw: m[0].slice(m[1].length) });
  }
  return out;
}

// How much the quoted words are the verse's own words, in their order (0-1): the share of the quote's word pairs found
// in the verse ("blessed are the meek … fed with honey" is not Matthew 5:5). Words are compared by their stems, so
// another translation's small differences ("believes" / "believeth") still count.
// (Arabic without a middle alef: "السماوات" and Van Dyke's "السموات" are one word)
const words = (s, L) => Q.flat(s).trim().split(' ').filter(Boolean).map(w => (L === 'ar' ? Q.arCore(w).replace(/(?<=.)ا/g, '') : Q.enStem(w)));
const pairs = (ws) => ws.slice(1).map((w, i) => ws[i] + ' ' + w);
function likeness(quote, verse, L) {
  const q = words(quote, L), v = words(verse, L);
  if (q.length < 2) return v.includes(q[0]) ? 1 : 0;
  const vp = new Set(pairs(v));
  const qp = pairs(q);
  const like = qp.filter(p => vp.has(p)).length / qp.length;
  // a word the verse does not have ("I make all things new and glorious") makes it another saying
  const vs = new Set(v);
  const missing = q.filter(w => w.length >= (L === 'ar' ? 3 : 4) && !vs.has(w)).length;
  return missing > Math.floor(q.length / 12) ? Math.min(like, 0.7) : like;
}
// the words quoted just before or just after a reference, or a few words away when those words only say who speaks
// ("In John 15:1, He says, “…”", "«…» كما يقول الرب في يوحنا 15: 1")
const QUOTES = /“([^”]{6,600})”|«([^»]{6,600})»|"([^"]{6,600})"/g;
const SPEAKS = /\b(?:says?|said|saith|writes?|wrote|written|declares?|declared|tells?|told|reads?|proclaims?|proclaimed|teaches|taught|answers?|answered|cries|cried|prays?|prayed|commands?|commanded|promises?|promised|speaks?|spoke|asks?|asked)\b|يقول|قال|تقول|يقال|نقرأ|مكتوب|يكتب|كتب|يعلن|أعلن|أجاب|يجيب|يصرخ|صرخ|يوصي|أوصى|يتكلم|تكلم|يسأل|سأل/i;
const speaker = (between) => between.length <= 40 && SPEAKS.test(between) && !/[.!?؟]|\d\s*[:：]\s*\d/.test(between) && between.trim().split(/\s+/).length <= 6;
function quoteNear(text, ref) {
  let best = null;
  for (const m of text.matchAll(QUOTES)) {
    const s = m.index, e = s + m[0].length;
    const gap = e <= ref.at ? ref.at - e : s >= ref.end ? s - ref.end : -1;
    if (gap < 0 || (gap > 8 && !speaker(e <= ref.at ? text.slice(e, ref.at) : text.slice(ref.end, s)))) continue;
    if (/[.!?؟]\s*$/.test(text.slice(Math.min(e, ref.at), Math.max(e, ref.at))) && e <= ref.at && ref.at - e > 3) continue;
    if (!best || gap < best.gap) best = { s, e, inner: m[1] || m[2] || m[3], open: m[0][0], close: m[0][m[0].length - 1], gap };
  }
  return best;
}

// Check one piece of an answer (a paragraph). src: { chapter(b, c), verses(L) }. Returns { text, fixes }.
async function check(text, L, src) {
  const refs = referencesIn(text);
  if (!refs.length) return { text: oneLanguage(text, L), fixes: [] };
  const edits = []; const fixes = [];
  for (const r of refs) {
    const ch = await src.chapter(r.book, r.chapter);
    const n = ch && ch.verses ? ch.verses.length : 0;
    const exists = n && r.v1 >= 1 && r.v1 <= n;
    if (exists && r.v2 > n) r.v2 = n;
    const verseText = exists ? ch.verses.slice(r.v1 - 1, r.v2).map(v => v[L]).join(' ') : '';
    const q = quoteNear(text, r);
    if (q) {
      const like = exists ? likeness(q.inner, verseText, L) : 0;
      if (like >= 0.8) continue; // the verse's words (a part of it, or another translation's wording)
      // another verse word for word? then the reference is what was wrong
      const found = await findVerse(q.inner, L, src);
      if (found && found.like >= 0.8 && found.like > like) {
        edits.push({ at: r.at, end: r.end, put: refText(found.b, found.c, found.v, null, L) });
        fixes.push({ ref: r.raw, to: refText(found.b, found.c, found.v, null, L), why: 'reference' });
      } else if (exists && verseText) {
        // (the quote's own closing stop or comma stays, so the sentence still reads: “…,” He said)
        const put = (verseText.length > 600 ? verseText.slice(0, 600) + ' …' : verseText).replace(/[.,;:،؛]\s*$/, '') + ((q.inner.match(/[.,;:!?،؛؟]$/) || [''])[0]);
        edits.push({ at: q.s + 1, end: q.e - 1, put });
        fixes.push({ ref: r.raw, why: 'quotation' });
      } else {
        // neither the reference nor the words are in the Bible: no quotation marks and no reference
        edits.push({ at: q.s, end: q.e, put: q.inner }, { at: r.at, end: r.end, put: '' });
        fixes.push({ ref: r.raw, why: 'not in the Bible' });
      }
      continue;
    }
    // no such verse: the chapter when it exists ("Romans 8"), else the book, so the sentence still reads
    if (!exists) {
      const put = n ? `${bookName(r.book, L)} ${r.chapter}` : bookName(r.book, L);
      edits.push({ at: r.at, end: r.end, put }); fixes.push({ ref: r.raw, to: put, why: 'no such verse' });
    }
  }
  // apply from the end so the places stay right
  let out = text;
  for (const e of edits.sort((x, y) => y.at - x.at)) out = out.slice(0, e.at) + e.put + out.slice(e.end);
  out = out.replace(/\(\s*[;,،]?\s*\)/g, '').replace(/\(\s*[;,،]\s*/g, '(').replace(/\s*[;,،]\s*\)/g, ')').replace(/[ \t]{2,}/g, ' ').replace(/ ([.,،;:])/g, '$1');
  return { text: oneLanguage(out, L), fixes };
}

// the verse that is these words, if any (the best match in the whole Bible)
async function findVerse(quote, L, src) {
  const list = await src.verses(L);
  const q = words(quote, L); if (q.length < 3) return null;
  // the quote's rarest-looking word must be in the verse (a quick sieve), then its word pairs decide
  const key = [...q].sort((x, y) => y.length - x.length)[0];
  let best = null;
  for (const v of list) {
    if (!(L === 'ar' ? Q.flat(v.t).replace(/(?<=\S)ا/g, '') : Q.flat(v.t)).includes(L === 'ar' ? key : key.slice(0, Math.max(3, key.length - 1)))) continue;
    const like = likeness(quote, v.t, L);
    if (!best || like > best.like) best = { ...v, like };
  }
  return best;
}

// One language only: an Arabic answer keeps no Latin words (a name in parentheses, a gloss), an English one no Arabic.
function oneLanguage(s, L) {
  // a word in another script that slipped in (Hebrew "לכן" in an Arabic answer, Greek in an Arabic one)
  s = s.replace(L === 'ar' ? /\s*[Ͱ-Ͽἀ-῿֐-׿]+(?:[\s'’-]+[Ͱ-Ͽἀ-῿֐-׿]+)*/g : /\s*[֐-׿]+(?:\s+[֐-׿]+)*/g, '').replace(/\s*\(\s*\)/g, '');
  if (L === 'ar') return s.replace(/\s*\((?:[^()]*[A-Za-z][^()؀-ۿ]*)\)/g, '').replace(/(^|[\s(])[A-Za-z][A-Za-z.'’\-]*(?:\s+[A-Za-z][A-Za-z.'’\-]*)*(?=$|[\s),.،؛:])/g, '$1').replace(/[ \t]{2,}/g, ' ');
  return s.replace(/\s*\((?:[^()]*[؀-ۿ][^()A-Za-z]*)\)/g, '').replace(/[؀-ۿ][؀-ۿ\s،]*[؀-ۿ]|[؀-ۿ]/g, '').replace(/[ \t]{2,}/g, ' ');
}

module.exports = { check, referencesIn, likeness, oneLanguage };
