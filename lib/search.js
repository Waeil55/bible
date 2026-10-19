// Lightweight full-text index over the Arabic commentaries (Arabic-aware normalisation + TF-IDF).
// The index is built from data/commentary/ar on first use and cached in data/search-index.json.
const fs = require('fs');
const path = require('path');
const commentary = require('./commentary');

const INDEX_FILE = path.join(__dirname, '..', 'data', 'search-index.json');

const AR_STOP = new Set(('في من على إلى الى عن أن ان إن هو هي هذا هذه هذان هؤلاء الذي التي الذين كان كانت ما لا لم لن قد كل مع بعد قبل حتى ثم أو او و بل إذ اذ إذا اذا لكن له لها لهم لنا لك لكم به بها بهم بنا ذلك تلك عند غير بين كما أي اي أيضا ايضا فقط هنا هناك أما اما إما إلا الا ليس ليست نحن أنا انا أنت انت هم هن تم كيف لماذا ماذا متى أين اين هل ولا فلا ولم فلم إنه انه إنها انها إنهم انهم فإن فان وإن وان لأن لان لأنه لانه كانوا كنت يكون تكون نكون أكون اكون يكونوا جدا جدًا حيث بينما إذن اذن ذات ذو أي ايها أيها يا').split(/\s+/));
const EN_STOP = new Set('the a an and or of to in on at by for with from as is are was were be been being it its this that these those he she they them his her their we our you your i me my not no but if then so than too very can could would should will shall do does did have has had which who whom whose what when where why how all any each few more most other some such only own same also into about over under again further here there'.split(/\s+/));

function normalizeArabic(s) {
  return s
    .replace(/[ً-ْٰـۖ-ۭ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
}
const AR_PREFIXES = ['وبال', 'وكال', 'فبال', 'ولل', 'وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و', 'ف', 'ب', 'ك', 'ل'];
function arVariants(tok) {
  const v = new Set([tok]);
  for (const p of AR_PREFIXES) {
    if (tok.startsWith(p) && tok.length - p.length >= 3) { v.add(tok.slice(p.length)); break; }
  }
  // common suffixes
  const base = [...v];
  for (const t of base) for (const suf of ['ها', 'هم', 'كم', 'نا', 'ات', 'ون', 'ين', 'ه', 'ي', 'ك']) {
    if (t.endsWith(suf) && t.length - suf.length >= 3) v.add(t.slice(0, -suf.length));
  }
  return [...v];
}
function enStem(t) {
  if (t.length > 5 && t.endsWith('ing')) return t.slice(0, -3);
  if (t.length > 4 && t.endsWith('ed')) return t.slice(0, -2);
  if (t.length > 4 && t.endsWith('es')) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith('s')) return t.slice(0, -1);
  return t;
}

// Tokenise text into index terms (each word may produce several variants).
function terms(text, forQuery = false) {
  const out = [];
  const norm = normalizeArabic(text.toLowerCase());
  for (const raw of norm.split(/[^\p{L}\p{N}]+/u)) {
    if (!raw || raw.length < 2) continue;
    if (/[؀-ۿ]/.test(raw)) {
      if (AR_STOP.has(raw)) continue;
      const vs = arVariants(raw).filter(v => !AR_STOP.has(v));
      out.push(...(forQuery ? vs : vs));
    } else {
      if (EN_STOP.has(raw) || /^\d+$/.test(raw)) continue;
      out.push(enStem(raw));
    }
  }
  return out;
}

// Index over all stored explanations: Arabic (both pastors) and English (Fr. Malaty's edition).
// docs: [{ lang, author, book, chapter, len }], postings: { term: [[docIdx, tf], ...] }
let index = null;

function build() {
  const docs = []; const postings = new Map();
  const add = (d) => {
    const idx = docs.length;
    docs.push({ lang: d.lang, author: d.author, book: d.book, chapter: d.chapter, len: d.text.length });
    const counts = new Map();
    for (const t of terms(d.text)) counts.set(t, (counts.get(t) || 0) + 1);
    for (const [t, c] of counts) {
      if (!postings.has(t)) postings.set(t, []);
      postings.get(t).push([idx, c]);
    }
  };
  for (const d of commentary.allArabic()) add(d);
  for (const d of commentary.allEnglish()) add(d);
  index = { version: 2, docs, postings: Object.fromEntries(postings), builtAt: Date.now(), fingerprint: commentary.fingerprint() };
  try { fs.writeFileSync(INDEX_FILE, JSON.stringify(index)); } catch (e) { console.warn('index not saved:', e.message); }
  return index;
}

function load() {
  if (index) return index;
  try {
    if (fs.existsSync(INDEX_FILE)) {
      const saved = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
      if (saved.version === 2 && saved.fingerprint === commentary.fingerprint()) index = saved;
    }
  } catch { /* rebuild below */ }
  if (!index) { console.log('search index: building…'); build(); }
  return index;
}

// Rebuild at most once a minute when explanation files were added or changed (cheap check: file stats only).
let lastCheck = 0;
function refresh() {
  if (!index || Date.now() - lastCheck < 60000) return;
  lastCheck = Date.now();
  if (commentary.fingerprint() !== index.fingerprint) { console.log('search index: rebuilding'); build(); }
}

// Words that describe the question rather than its subject (pastor names, "explain", "what does … say").
const QUERY_STOP = new Set(terms('fr father abouna bishop anba pastor pastors priest encyclopedia makarios yoannes pope shenouda lamey fayez zakhary البابا شنوده شنودة لمعي فايز زخاري الأنبا الموسوعة الكنسية مكاريوس يوأنس tadros yacoub yakoub malaty fekry fikry antonious antonios explain explanation meaning mean means say says said tell commentary interpret interpretation chapter verse verses bible church orthodox coptic please القمص الأب ابونا أبونا تادرس يعقوب ملطي فكري أنطونيوس انطونيوس اشرح شرح تفسير فسر معنى يعني يقول يقولون قال ماذا الآباء الاباء الكنيسة الأصحاح الاصحاح الآية الاية آية'));
function queryTerms(q) {
  // English words of one or two letters ("hi", "ok") are not searched: they match typos and abbreviations
  const all = [...new Set(terms(q, true))].filter(t => /[؀-ۿ]/.test(t) || t.length >= 3);
  const kept = all.filter(t => !QUERY_STOP.has(t));
  return kept.length ? kept : all;
}
// Reference lists and footnotes (many numbers, volume/page markers) are not answers.
function isReferenceList(text) {
  const digits = (text.match(/\d/g) || []).length;
  return digits / Math.max(1, text.length) > 0.06 || /\b(Vol\.|PG \d|PL \d|Hom\.?\s*\d|N\.P\.N\.F|ANF)\b/.test(text) && text.length < 400;
}

function scoreDocs(q, lang) {
  const ix = load();
  const qs = queryTerms(q);
  const N = ix.docs.length || 1;
  const scores = new Map();
  for (const t of qs) {
    const post = ix.postings[t];
    if (!post) continue;
    const idf = Math.log(1 + N / post.length);
    for (const [d, tf] of post) {
      if (lang && ix.docs[d].lang !== lang) continue;
      const len = ix.docs[d].len || 1;
      scores.set(d, (scores.get(d) || 0) + idf * (tf / (tf + 1.2 * (0.25 + 0.75 * len / 30000))));
    }
  }
  return { ix, qs, scores };
}

// Chapter-level hits. lang: 'ar' (default, as before), 'en', or null for both.
function query(q, { limit = 8, exclude = [], lang = 'ar' } = {}) {
  refresh();
  const { ix, scores } = scoreDocs(q, lang);
  const ex = new Set(exclude.map(e => `${e.author}:${e.book}:${e.chapter}`));
  return [...scores.entries()]
    .map(([d, s]) => ({ ...ix.docs[d], score: s }))
    .filter(d => !ex.has(`${d.author}:${d.book}:${d.chapter}`))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

// Paragraph-level hits inside the best chapters: the passages that best answer the question.
// only: { author, book, chapter } to search inside that one explanation ({ author } alone: in all of that pastor's).
function passages(q, { lang = 'ar', limit = 4, chapters = 6, read, only = null } = {}) {
  refresh();
  const { ix, qs, scores } = scoreDocs(q, lang);
  if (!qs.length) return [];
  const N = ix.docs.length || 1;
  const idf = new Map(qs.map(t => [t, Math.log(1 + N / ((ix.postings[t] || []).length || 1))]));
  const inOnly = (d) => !only || (ix.docs[d].author === only.author && (only.book == null || (ix.docs[d].book === only.book && ix.docs[d].chapter === Number(only.chapter))));
  const top = [...scores.entries()].filter(([d]) => inOnly(d)).sort((a, b) => b[1] - a[1]).slice(0, chapters).map(([d, s]) => ({ ...ix.docs[d], score: s }));
  // two-word phrases from the question ("good shepherd"), to reward passages that use them together
  const words = q.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 2);
  const phrases = words.slice(1).map((w, i) => `${words[i]} ${w}`).filter(p => p.split(' ').every(w => !QUERY_STOP.has(terms(w)[0])));
  const out = [];
  for (const doc of top) {
    const rec = read(doc.lang, doc.author, doc.book, doc.chapter);
    if (!rec) continue;
    const blocks = [...rec.html.matchAll(/<(p|h3)>[\s\S]*?<\/\1>/g)].map(m => m[0]);
    blocks.forEach((b, i) => {
      if (!b.startsWith('<p>')) return;
      const text = b.replace(/<[^>]+>/g, ' ');
      if (text.length < 80 || isReferenceList(text)) return;
      const ts = new Set(terms(text));
      let s = 0, matched = 0;
      for (const t of qs) if (ts.has(t)) { s += idf.get(t); matched++; }
      if (!matched) return;
      const low = text.toLowerCase();
      for (const p of phrases) if (low.includes(p)) s *= 1.6;
      // reward covering more of the question, slightly prefer paragraphs of readable length
      s *= (matched / qs.length) * (text.length > 1500 ? 0.8 : 1);
      // keep the paragraph together with its nearest heading for context
      let head = '';
      for (let j = i - 1; j >= 0 && j >= i - 8; j--) if (blocks[j].startsWith('<h3>')) { head = blocks[j]; break; }
      out.push({ ...doc, score: s * (1 + doc.score / 50), html: head + b });
    });
  }
  // best passages, at most two per chapter
  const per = new Map(); const result = [];
  for (const p of out.sort((a, b) => b.score - a.score)) {
    const k = `${p.lang}:${p.author}:${p.book}:${p.chapter}`;
    if ((per.get(k) || 0) >= 2) continue;
    per.set(k, (per.get(k) || 0) + 1);
    result.push(p);
    if (result.length >= limit) break;
  }
  return result;
}

function status() {
  const ix = load();
  return { docs: ix.docs.length, terms: Object.keys(ix.postings).length, builtAt: ix.builtAt };
}

// The question's search terms with their weight (rarer words weigh more), for picking the parts of a text that answer it.
function weights(q) {
  const ix = load(); const N = ix.docs.length || 1;
  return new Map(queryTerms(q).map(t => [t, Math.log(1 + N / ((ix.postings[t] || []).length || 1))]));
}

module.exports = { query, passages, build, load, status, terms, weights };
