// Explanation of a single verse, cut from the stored chapter explanations using their verse index
// (Arabic: the verse anchors of the original pages; English: the outline/quote index of the edition).
const commentary = require('./commentary');

// Returns { html, verses: [first,last], exact } or null when the chapter has no verse index.
function segmentFor(rec, verse) {
  const idx = rec && rec.verseIndex;
  if (!idx || !idx.length) return null;
  const v = Number(verse);
  const spans = idx.map((e, k) => ({ ...e, end: k + 1 < idx.length ? idx[k + 1].at : rec.html.length }));
  let hits = spans.filter(e => e.v.includes(v));
  let exact = true;
  if (!hits.length) {
    // the verse is explained inside the section that starts with an earlier verse
    const before = spans.filter(e => Math.max(...e.v) < v);
    if (!before.length) {
      // a verse before the first marked one (John 15:1 when only verses 2, 3, 14… are marked): the explanation
      // opens with it, ahead of the first marker
      const first = Math.min(...idx[0].v);
      if (!(v < first) || idx[0].at < 200) return null;
      return { html: rec.html.slice(0, idx[0].at), verses: [1, Math.max(1, first - 1)], exact: false };
    }
    hits = [before[before.length - 1]];
    exact = false;
  }
  // a verse can be named in several places (e.g. a heading and its detailed comment): join them
  const html = hits.map(e => rec.html.slice(e.at, e.end)).join('\n');
  const all = [...new Set(hits.flatMap(e => e.v))].sort((a, b) => a - b);
  return { html, verses: [all[0], all[all.length - 1]], exact };
}

function forVerse(book, chapter, verse) {
  const out = [];
  for (const author of Object.keys(commentary.AUTHORS)) {
    const ar = commentary.read('ar', author, book, chapter);
    const en = commentary.read('en', author, book, chapter);
    if (!ar && !en) continue;
    out.push({
      author, authorName: commentary.AUTHORS[author],
      source: ar ? ar.source : null,
      ar: ar ? segmentFor(ar, verse) : null,
      en: en ? segmentFor(en, verse) : null,
      enSource: en ? { source: en.source, sourceName: en.sourceName } : null,
      hasChapter: { ar: Boolean(ar), en: Boolean(en) },
    });
  }
  return out;
}

module.exports = { segmentFor, forVerse };
