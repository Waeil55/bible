// Verse index for explanations whose pages carry no verse anchors (H.H. Pope Shenouda III's contemplations):
// a heading or paragraph that opens with a quotation of a verse of this chapter, or that names the
// reference "(نش 1: 5)" / "(Jonah 1:5)", marks where the explanation of that verse begins.
// Returns [{ at, v: [verses] }] like the crawler's anchor index (offsets into html, ascending).

const TASHKEEL = /[ً-ْٰـ]/g;
function norm(s, lang) {
  s = s.toLowerCase().replace(TASHKEEL, '');
  if (lang === 'ar') s = s.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
  return s.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
}

// Word stems, so that the Coptic (Agpeya) wording the Pope quotes still meets the Van Dyke text
// ("ونج" / "نج", "الموتى" / "الموت", "فليخز" / "يخزون"; "sinners" / "sinner").
function stem(w, lang) {
  if (lang === 'ar') {
    let s = w;
    for (let k = 0; k < 2 && s.length > 3; k++) { const t = s.replace(/^(وال|فال|بال|كال|لل|ال|و|ف|ب|ل|ك|س)/, ''); if (t.length < 2) break; s = t; }
    if (s.length > 3) s = s.replace(/(كما|هما|ون|ين|ات|ني|نا|كم|هم|هن|ها|ه|ك|ي|ا|ى)$/, '');
    return s;
  }
  return w.length > 4 ? w.replace(/(eth|est|ing|ed|es|s)$/, '') : w;
}
const STOP = new Set(['يا', 'رب', 'الرب', 'في', 'من', 'لا', 'الى', 'الي', 'على', 'علي', 'عن', 'ان', 'قد', 'هو', 'هي', 'انا', 'انت', 'كل', 'ما', 'لم', 'لن', 'مع', 'ثم', 'او', 'هذا', 'هذه', 'الله', 'لان', 'لانه',
  'the', 'and', 'of', 'to', 'in', 'a', 'for', 'is', 'he', 'his', 'me', 'my', 'i', 'you', 'your', 'thy', 'thou', 'thee', 'lord', 'o', 'be', 'it', 'that', 'not', 'unto', 'shall', 'will', 'with']);

// Which verse of the chapter does this quotation come from? (null when it is not clearly one of them)
// Most of the quoted words must appear in the verse, at least one of them a real word (not "يا رب").
function matchVerse(quote, verses, lang, after = 0) {
  const q = norm(quote, lang).slice(0, 14);
  if (q.length < 2) return null;
  const qs = q.map(w => stem(w, lang));
  let best = null, score = 0;
  verses.forEach((text, k) => {
    const vw = norm(text, lang);
    const vs = new Set([...vw, ...vw.map(w => stem(w, lang))]);
    let hit = 0, strong = 0;
    q.forEach((w, i) => { if (vs.has(w) || vs.has(qs[i])) { hit++; if (!STOP.has(w) && qs[i].length >= 3) strong++; } });
    if (!strong || hit < Math.max(2, Math.ceil(q.length * 0.6))) return;
    // ties go to the first verse not yet passed (sections follow the verses in order)
    const s = hit + strong * 0.5 + (k + 1 >= after ? 0.25 : 0);
    if (s > score) { score = s; best = k + 1; }
  });
  return best;
}

const QUOTE = /[«"“]([^«»"“”]{8,400})[»"”]/g;

// refRe(chapter) matches "(name ch: v)" or "(name ch: v-w)" for this book and chapter.
function quoteIndex(html, verses, { lang = 'ar', chapter, bookNames = [] } = {}) {
  const ref = bookNames.length
    ? new RegExp(`(?:${bookNames.join('|')})\\.?\\s*${chapter}\\s*[:：]\\s*(\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3}))?`)
    : null;
  const out = [];
  let lastV = 0;
  for (const m of html.matchAll(/<(p|h3)>([\s\S]*?)(?=<p>|<h3>|$)/g)) {
    const at = m.index;
    const block = m[2].replace(/<[^>]+>/g, '').trim();
    if (!block) continue;
    const head = m[1] === 'h3' ? block : block.slice(0, 260);
    let vs = null;
    const r = ref && head.match(ref);
    if (r) {
      const a = +r[1], b = r[2] ? +r[2] : a;
      if (a >= 1 && a <= verses.length && b >= a && b - a < 30) vs = Array.from({ length: Math.min(b, verses.length) - a + 1 }, (_, k) => a + k);
    }
    if (!vs) {
      // the quotation must open the block (a quotation inside the argument is a citation, not a new section)
      const q = [...head.matchAll(QUOTE)].find(x => x.index < (m[1] === 'h3' ? 400 : 40));
      const quote = q ? q[1] : (m[1] === 'h3' ? head.replace(/^\s*[\d\-.()]+\s*/, '') : null);
      const v = quote && matchVerse(quote, verses, lang, lastV);
      if (v) vs = [v];
    }
    if (!vs) continue;
    // a quotation of an earlier verse after we already moved past it is a look back, not a new section
    if (Math.max(...vs) < lastV - 1 && m[1] !== 'h3') continue;
    lastV = Math.max(lastV, ...vs);
    const prev = out[out.length - 1];
    if (prev && prev.at === at) { for (const v of vs) if (!prev.v.includes(v)) prev.v.push(v); }
    else out.push({ at, v: vs });
  }
  // a chapter's table of contents names the sections again further on: keep only the sections themselves
  return out.filter((e, k) => {
    const end = k + 1 < out.length ? out[k + 1].at : html.length;
    return end - e.at >= 300 || !e.v.every(v => out.slice(k + 1).some(x => x.v.includes(v)));
  });
}

module.exports = { quoteIndex, matchVerse, norm };
