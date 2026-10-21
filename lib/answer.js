// The Bible Helper's own answers, with no AI: the answer to the question first, then where it comes from.
// It reads the question (lib/question.js) and answers it from the right place:
//   a verse          - the verse, then the pastors' explanation of it in brief
//   a chapter        - what the chapter is about: its title and parts as the pastors set them out
//   a book           - who wrote it, where, when, to whom, why (the introductions to the book), how many chapters
//   who / what is X  - the Bible dictionary's entry on X, and a verse that names it
//   a fact           - the sentence that answers it in the Bible text, the dictionary or the explanations
//   a teaching       - the sentence that answers it in the explanations and the church books (Library)
// Every sentence it gives is quoted from those texts, in the question's language only. When nothing in them answers
// the question, it says so and shows the nearest passages.
// The texts are read through a source (lib/answer-source.js on the server; tools/static/static-api.js on the
// static site, over its JSON files), so the same code answers in both places.
const Q = require('./question');
const { books } = require('./bible');
const commentary = require('./commentary');
const { segmentFor } = require('./verses');

let source = null;
function setSource(s) { source = s; }
function src() { return source || (source = require('./answer-source')()); }

const NAMES = () => Object.fromEntries(Object.entries(commentary.AUTHORS).map(([id, a]) => [id, a.short || a]));
const bookName = (id, L) => { const b = books.find(x => x.id === id); return b ? b[L] : id; };
const refText = (b, c, v, v2, L) => `${bookName(b, L)} ${c}${v ? (L === 'ar' ? ': ' : ':') + v + (v2 && v2 !== v ? '-' + v2 : '') : ''}`;
const quote = (s, L) => (L === 'ar' ? `«${s}»` : `“${s}”`);
const T = {
  ar: { intro: 'مقدمة السفر', none: 'لا أجد في النصوص المحفوظة جوابًا مباشرًا عن هذا السؤال.', near: 'أقرب ما وجدته:', bible: 'من الكتاب المقدس', expl: 'من التفسير',
    dict: 'من قاموس الكتاب المقدس', lib: 'من كتب الكنيسة', brief: 'باختصار', chapters: (b, n) => `عدد أصحاحات ${b}: ${n}.`, parts: 'وأقسامه:', more: 'وفي الشرح أيضًا' },
  en: { intro: 'introduction', none: 'I can\'t find a direct answer to this in the stored texts.', near: 'The nearest I found:', bible: 'From Scripture', expl: 'From the explanations',
    dict: 'From the Bible dictionary', lib: 'From the church books', brief: 'In brief', chapters: (b, n) => `${b} has ${n} chapters.`, parts: 'Its parts:', more: 'The explanations also say' },
};

// ---------- text ----------
const SITE_NOTE = /\(?\s*(?:اقرأ مقال[اًا]* آخر|انظر أيض[اًا]*|← انظر|اقرأ أيض[اًا]*)[^)\n]{0,200}?(?:الأنبا تكلا|موقع|St-Takla)[^)\n]*\)?|[^.\n]{0,120}(?:here on|at) st-takla\.org[^.\n]*\.?|\*\s*انظر أيض[اًا]*:[^\n]*|←[^\n]*/gi;
function plainOf(html) {
  return String(html || '')
    .replace(/<sup>[\s\S]*?<\/sup>/g, '').replace(/<br\s*\/?>/g, '\n').replace(/<\/(p|h3|h4|li|div|tr)>/g, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(SITE_NOTE, ' ').replace(/\[\d{1,3}\]|\(\d{1,3}\)(?=\s|$|[.،,])/g, '').replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '')
    .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim();
}
// one language only: an Arabic answer keeps no Latin words, an English one no Arabic
function pure(s, L) {
  s = L === 'ar'
    ? s.replace(/\(\s*[A-Za-z][^()؀-ۿ]*\)/g, '').replace(/[A-Za-z][A-Za-z.'’\- ]*[A-Za-z.]/g, '')
    : s.replace(/\(\s*[؀-ۿ][^()A-Za-z]*\)/g, '').replace(/[؀-ۿ][؀-ۿ\s،]*/g, '');
  return s.replace(/\(\s*[,،;:.]?\s*\)/g, '').replace(/[ \t]{2,}/g, ' ').replace(/ ([.,،:;])/g, '$1').trim();
}
// the sentences of a text (long ones cut at a comma)
function sentences(text) {
  const out = [];
  for (const para of String(text).split('\n')) {
    // not after an abbreviation ("St. Paul", "1 Sam. 8", "cf.")
    const parts = para.split(/(?<=[.!?؟])\s+(?=\S)/).reduce((acc, p) => {
      if (acc.length && ABBR.test(acc[acc.length - 1])) acc[acc.length - 1] += ' ' + p; else acc.push(p);
      return acc;
    }, []);
    let carry = '';
    for (let p of parts) {
      p = (carry ? carry + ' ' : '') + p.trim(); carry = '';
      if (p.length < 30 && !/[.!?؟]$/.test(p)) { carry = p; continue; }
      if (p.length > 480) { const cut = Math.max(p.lastIndexOf('،', 420), p.lastIndexOf(',', 420), p.lastIndexOf('؛', 420)); p = p.slice(0, cut > 160 ? cut : 420).trim() + ' …'; }
      out.push(p);
    }
    if (carry) out.push(carry);
  }
  // without list numbers, footnote numbers and bullets at the start ("2- …", "2449 The reasons …", "+ …")
  // (nor the verse's words before "=", as Fr. Fekry writes "وله قد خلق = …")
  return out.map(s => s.replace(/^\s*(?:[+*•]|\d{1,4}\s*[-.)]|\d{3,4}(?=\s+\p{Lu}))\s*/u, '').replace(/^[^=.]{2,40}=\s*(?=\S)/, '')).filter(s => s.replace(/[^\p{L}]/gu, '').length >= 12);
}
const ABBR = /(?:^|[\s(])(?:St|Sts|Fr|Frs|Dr|Mr|Mrs|Rev|cf|ch|chs|vol|vols|vv|ver|viz|i\.e|e\.g|A\.D|B\.C|ca|no|pp?|Gen|Ex|Exod|Lev|Num|Deut|Josh|Judg|Sam|Kgs|Chr|Neh|Esth|Ps|Psa|Prov|Eccl|Isa|Jer|Lam|Ezek|Dan|Hos|Obad|Mic|Nah|Hab|Zeph|Hag|Zech|Mal|Matt|Mt|Mk|Lk|Jn|Rom|Cor|Gal|Eph|Phil|Col|Thess|Tim|Tit|Phlm|Heb|Jas|Pet|Apoc|[A-Z])\.$/;
const clipAt =(s, n) => (s.length <= n ? s : s.slice(0, Math.max(s.lastIndexOf(' ', n), n * 0.7)) + ' …');
// headings: "THE WRITER OF THE BOOK" -> "The writer of the book"; "(1) مَثَل الخروف الضال (ع1 -7):" -> "مثل الخروف الضال (ع1-7)"
function cleanHeading(h, L) {
  let s = plainOf(h).replace(/\s+/g, ' ').replace(/[:：]\s*$/, '').replace(/^\(?\d{1,2}\)?\s*[-.)]?\s*|^[IVX]{1,4}\s*[-.]\s*/, '').trim();
  if (L === 'en' && s === s.toUpperCase()) s = s.charAt(0) + s.slice(1).toLowerCase().replace(/\b(god|lord|jesus|christ|holy|spirit|father|son|paul|peter|john|israel|church)\b/g, w => w[0].toUpperCase() + w.slice(1));
  s = s.replace(/^الآيات\s*\(([^)]+)\)\s*:?\s*\(([^)]+)\)$/, '$2 ($1)').replace(/\(ع\s*(\d+)\s*-\s*(\d+)\)/, '(ع$1-$2)');
  return s;
}
const BANNER = /تفسير|شرح الكتاب المقدس|سلسلة|الحواشي|المراجع|موقع الأنبا تكلا|footnote|^part\s+\d|^chapter\s+\w+$|^الأصحاح\s+\S+$|^الاصحاح|CSEL|\bPG\s*\d|\bPL\s*\d|inspiration from|^an inspiration|^let me\b|^\d+$|^المقدمة$|^مقدمة$|^introduction$/i;

// ---------- the Bible text ----------
const verseFlat = new WeakMap();
function vflat(v) { let f = verseFlat.get(v); if (!f) { f = Q.flat(v.t); verseFlat.set(v, f); } return f; }
async function verseText(b, c, v, L) { const ch = await src().chapter(b, c); const x = ch && ch.verses[v - 1]; return x ? x[L] || '' : ''; }

// Each term's weight: rarer in the Bible weighs more (a word the Bible never uses, e.g. "Theotokos", weighs most).
async function weigh(a) {
  const list = await src().verses(a.L); const N = list.length || 1;
  for (const t of a.terms) {
    let df = 0; for (const v of list) if (Q.holds(vflat(v), t, a.L, true)) df++;
    t.df = df; t.idf = Math.log(1 + N / (1 + df));
  }
  return list;
}

// ---------- scoring a sentence as an answer ----------
const PRIOR = { fact: { bible: 1, dict: 0.93, comm: 0.86, lib: 0.8 }, topic: { bible: 0.8, dict: 0.85, comm: 1, lib: 1 } };
let arNames = null; // Arabic dictionary entries that are names (people, places)
function fit(text, c, a) {
  const L = a.L;
  if (a.wh === 'howmany' || a.wh === 'howold') return Q.hasNumber(c.toks ? ' ' + c.toks.join(' ') + ' ' : Q.flat(text), L) ? 1.12 : 0.35;
  if (a.wh === 'who') {
    const names = namesIn(text, a).length;
    return names ? 1.08 + 0.03 * Math.min(3, names) : 0.8;
  }
  if (a.wh === 'where') {
    const cue = L === 'en' ? /\b(in|at|to|from|into|unto|of) (the (city|land|town|isle|island|wilderness|desert|mount) (of |that is called )?)?[A-Z]/.test(text) : /(في|الى|من|بارض|بمدينه|بجزيره) /.test(Q.norm(text));
    const names = namesIn(text, a).length;
    return (cue ? 1.08 : 0.85) * (1 + 0.04 * Math.min(4, names));
  }
  if (a.wh === 'when') return Q.hasNumber(Q.flat(text), L) || /\b(year|day|night|hour|after|before|when|while)\b|(سنه|يوم|ليله|ساعه|بعد|قبل|عندما|حين|لما)/.test(Q.norm(text)) ? 1.05 : 0.85;
  if (a.wh === 'why') {
    // the reason given right by the question's words ("تجسد ابن الله ليعيد الصورة", "He became man to save us")
    const toks = c.toks || Q.flat(text).trim().split(' ');
    const at = a.terms.flatMap(t => Q.positions(toks, t, L));
    const why = toks.map((w, i) => (L === 'ar' ? /^(لكي|كي|لان|لانه|لانها|لانهم|لاجل|اجل|حتي|سبب|السبب|بسبب|غايه|هدف)$/.test(w) || /^ل[يتن][^ ]{2,}/.test(w) : /^(because|so|order|purpose|reason|save|redeem|restore|sake|salvation)$/.test(w)) ? i : -1).filter(i => i >= 0);
    if (!why.length && !Q.hasCause(text, L)) return 0.85;
    return why.some(i => at.some(p => Math.abs(i - p) <= 6)) ? 1.25 : 1.05;
  }
  // "what is X?" / "ما معنى X؟": a sentence that says what X is: best "X is …" right after the question's words
  // ("the fruit of the Spirit is love, joy, peace …", "ثمر الروح فهو محبة …"), else one that says "is" / "هو" / "means"
  // (the words must open the sentence: "the fruit of the Spirit is …", not "praying to each Person of the Trinity is …")
  if ((a.wh === 'what' || a.wh === 'explain') && c.chain && c.toks && c.chain[0] <= 2) {
    let j = c.chain[1] + 1; // past references written after the words ("The fruits of the Spirit (Gal. 5:22, 23) are …")
    while (j < c.toks.length && j - c.chain[1] <= 10 && (/^\d+$/.test(c.toks[j]) || /^\d+$/.test(c.toks[j + 1] || ''))) j++;
    const nx = (c.toks[j] || '').replace(/^(و|ف)(?=..)/, '');
    // Scripture saying what it is comes first; "what are the X?" is best answered by a list ("love, joy, peace, …")
    const list = /^\s*what are\b/i.test(a.question) && (text.match(/,/g) || []).length >= 3 ? 1.15 : 1;
    if (/^(is|are|was|were|means|signifies|هو|هي|هم|يعني|تعني|اي|معناه)$/.test(nx)) return (c.from === 'bible' ? 1.8 : 1.4) * list;
  }
  if (a.wh === 'what' || a.wh === 'explain') return (L === 'en' ? /\b(is|are|was|means|signifies|refers to|is called|is regarded as|that is)\b/i.test(text) : / (هو|هي|هم|يعني|تعني|معناه|معناها|اي|اى|بمعني|المقصود) /.test(Q.flat(text))) ? 1.08 : 0.9;
  return 1;
}
// a sentence that asks (or starts asking) is not an answer
const ASKS = { en: /^(why|how|what|who|where|when|which|is|are|do|does|did|can|should)\b/i, ar: /^(لماذا|كيف|ما|ماذا|من|اين|متي|هل|لم|اي)\s/ };
function rate(text, a, kind, from, extra = {}) {
  const c = Q.cover(text, a, extra.implied || [], !!extra.bible);
  c.from = from;
  if (!c.n) return null;
  const len = text.length;
  const asks = /[?؟]\s*["”»]?$/.test(text) || ASKS[a.L].test(a.L === 'ar' ? Q.norm(text) : text);
  const lenFit = (len < 40 ? 0.6 : len > 420 ? 0.85 : 1) * (asks ? 0.5 : 1);
  const score = Math.pow(c.cov, 1.4) * fit(text, c, a) * PRIOR[kind][from] * lenFit * (1 + 0.3 * Math.min(3, c.near)) * (extra.bonus || 1);
  return { text, from, cov: c.cov, n: c.n, near: c.near, chain: c.chain, score, ...extra.meta };
}

// ---------- the places answers come from ----------
// Bible verses that hold most of the question's words (a sentence that runs on into the next verse keeps it).
async function bibleCandidates(a, kind, list, limit = 40) {
  const total = a.terms.reduce((s, t) => s + t.idf, 0) || 1;
  const found = [];
  list.forEach((v, i) => {
    let got = 0; const f = vflat(v);
    for (const t of a.terms) if (Q.holds(f, t, a.L, true)) got += t.idf;
    if (got / total >= 0.45) found.push([v, got, i]);
  });
  found.sort((x, y) => y[1] - x[1]);
  const out = [];
  const life = /(كم سنه عاش|كم عاش|كم عمر|how long did .* live|how many years did .* live|how old was .* when (he|she) died)/.test(Q.norm(a.question));
  for (const [v, , i] of found.slice(0, 400)) {
    let bonus = 1;
    if (a.scope && v.b === a.scope.book && v.c === a.scope.chapter) bonus *= 1.2;
    const lifespan = life && /(كل ايام|all the days of)/.test(Q.norm(v.t));
    if (lifespan) bonus *= 1.5;
    // a verse is read with the verses around it: "the third day" said of Christ's burial, not of Lazarus or the witnesses
    const around = list.slice(Math.max(0, i - 3), i + 4).filter(x => x.b === v.b && x.c === v.c).map(x => x.t).join(' ');
    bonus *= 0.75 + 0.35 * Q.cover(around, a, [], true).cov;
    const r = rate(v.t, a, kind, 'bible', { bonus, bible: true, meta: { b: v.b, c: v.c, v: v.v, lifespan } });
    if (r) out.push(r);
  }
  out.sort((x, y) => y.score - x.score || x.text.length - y.text.length);
  return out.slice(0, limit);
}
// A verse with the verses that finish its sentence (KJV: the next verse starts in lower case; a verse ending in a comma)
async function verseSpan(r, L) {
  let text = r.text; let end = r.v;
  for (let k = 1; k <= 2; k++) {
    const next = await verseText(r.b, r.c, r.v + k, L);
    if (!next) break;
    const open = L === 'en' ? /[,;:]$/.test(text.trim()) || /^[a-z]/.test(next) : /[،,:؛]$/.test(text.trim());
    if (!open) break;
    text += ' ' + next; end = r.v + k;
  }
  return { text, end };
}

// The commentaries' paragraphs that match (lib/search.js), cut into sentences.
async function commentaryCandidates(a, kind, limit = 6) {
  // the question as asked, and with the other forms of its words ("buried", "the Lord" for "tomb", "Jesus")
  const wide = [a.question, ...a.terms.filter(t => t.line).flatMap(t => t.alts.map(f => f.replace(/^[=~]/, '')))].join(' ');
  const [asked, widened] = await Promise.all([src().passages(a.question, { lang: a.L, limit, chapters: 10 }), wide !== a.question ? src().passages(wide, { lang: a.L, limit: Math.ceil(limit / 2), chapters: 6 }) : []]);
  const hits = asked.concat(widened.filter(w => !asked.some(h => h.html === w.html)));
  const out = [];
  for (const h of hits) {
    const plain = pure(plainOf(h.html), a.L);
    const ss = sentences(plain);
    ss.forEach((s, i) => {
      let bonus = 1;
      if (a.scope && h.book === a.scope.book && h.chapter === a.scope.chapter) bonus *= 1.25;
      if (a.focus && h.author === a.focus) bonus *= 1.15; // asked from under this pastor's explanation, or naming him
      const r = rate(s, a, kind, 'comm', { bonus, meta: { author: h.author, book: h.book, chapter: h.chapter, ctx: ss, at: i } });
      if (r) out.push(r);
    });
  }
  return out.sort((x, y) => y.score - x.score);
}

// A word index (dictionary entries, Library chapters): the documents holding most of the question's words.
const decode = (s) => { let last = 0; return String(s || '').split(',').filter(Boolean).map(g => (last += parseInt(g, 36))); };
const libNorm = (s) => String(s).normalize('NFKD').replace(/[̀-ًͯ-ٰٟـ]/g, '').toLowerCase().replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
const libKey = (w) => {
  if (/^[a-z0-9]+$/.test(w)) return w.length > 3 ? w.replace(/(?:'s|s)$/, '') : w;
  const m = /^(وال|بال|فال|كال|لل|ال)(.{2,})$/.exec(w); return m ? m[2] : w;
};
const shardOf = (w, n) => { let h = 0; for (let i = 0; i < w.length; i++) h = (h * 31 + w.charCodeAt(i)) >>> 0; return h % n; };
// titles: the index also has the titles' words under "^word" (the Library): a chapter whose title holds the question's
// words comes first.
async function indexHits(a, meta, getShard, limit, titles = false) {
  if (!meta) return [];
  // a term's keys: every form of it (for a phrase, its rarest-looking word: the longest)
  const keysOf = (t) => [...new Set(t.alts.map(f => libKey(libNorm(f.replace(/^=/, '').split(' ').sort((x, y) => y.length - x.length)[0]))).filter(k => k.length >= 2))];
  const tk = a.terms.map(keysOf);
  const all = tk.flat().concat(titles ? tk.flat().map(k => '^' + k) : []);
  const need = [...new Set(all.map(k => shardOf(k, meta.shards)))];
  const shards = new Map(await Promise.all(need.map(async i => [i, (await getShard(i)) || {}])));
  const N = meta.docs.length || 1;
  const score = new Map(), inTitle = new Map();
  tk.forEach((keys, ti) => {
    const docs = new Set(), tdocs = new Set();
    for (const k of keys) {
      for (const d of decode(shards.get(shardOf(k, meta.shards))[k])) docs.add(d);
      if (titles) for (const d of decode(shards.get(shardOf('^' + k, meta.shards))['^' + k])) tdocs.add(d);
    }
    if (!docs.size) return;
    const w = Math.log(1 + N / docs.size) * (a.terms[ti].idf || 1);
    for (const d of docs) score.set(d, (score.get(d) || 0) + w);
    for (const d of tdocs) inTitle.set(d, (inTitle.get(d) || 0) + 1);
  });
  return [...score.entries()].map(([d, s]) => ({ d, s: s * (1 + 1.2 * (inTitle.get(d) || 0)), inTitle: inTitle.get(d) || 0 }))
    .sort((x, y) => y.s - x.s).slice(0, limit);
}

// The Bible dictionary: the entries that hold the question's words, and the entries the question names.
const dictCache = {};
async function dict(L) {
  if (!dictCache[L]) {
    dictCache[L] = (async () => {
      const ix = await src().dict(L); if (!ix) return null;
      const keys = new Map();
      ix.rows.forEach((r, i) => r[2].split('|').forEach((k, n) => { const common = k[0] === '!'; k = k.replace(/^!/, ''); if (!k) return; if (!keys.has(k)) keys.set(k, []); keys.get(k).push({ i, first: n === 0, common }); }));
      for (const l of keys.values()) l.sort((x, y) => y.first - x.first);
      return { ...ix, keys };
    })();
  }
  return dictCache[L];
}
const dictKey = (s, L) => (L === 'ar' ? Q.normAr(s).replace(/[^ء-ي0-9]+/g, ' ').trim() : String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
async function entryNamed(name, L) {
  const d = await dict(L); if (!d) return null;
  let k = dictKey(name, L).replace(L === 'ar' ? /^(ال)(?=...)/ : /^(the|a|an) /, (m) => (L === 'ar' ? m : ''));
  const tries = L === 'ar' ? [k, k.replace(/^ال/, ''), k.replace(/^و/, '')] : [k, k.replace(/s$/, '')];
  for (const t of tries) { const l = d.keys.get(t); if (l && l.length) { const r = d.rows[l[0].i]; return { id: r[0], title: r[1].split('|')[0].trim() }; } }
  return null;
}
// the dictionary's names (people, places) written in the question, longest first
async function entriesIn(question, L) {
  const d = await dict(L); if (!d) return [];
  const toks = dictKey(question, L).split(' ');
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    for (let n = Math.min(4, toks.length - i); n >= 1; n--) {
      let k = toks.slice(i, i + n).join(' ');
      if (L === 'ar' && n === 1) k = k.replace(/^(و|ف|ب|ل|ال|وال|بال|لل)(?=...)/, '');
      const l = d.keys.get(k);
      const ok = l && l.find(x => !x.common);
      if (ok && !(L === 'en' && n === 1 && /^[a-z]/.test((question.match(new RegExp(`\\b${Q.esc(toks[i])}\\b`, 'i')) || [''])[0]))) {
        const r = d.rows[ok.i]; out.push({ id: r[0], title: r[1].split('|')[0].trim(), key: k }); i += n - 1; break;
      }
    }
  }
  return out;
}
async function entryText(L, id) { const e = await src().dictEntry(L, id); return e ? { title: e.t, plain: pure(plainOf(e.h).replace(/\(q\.v\.\)/g, ''), L), html: e.h } : null; }
async function dictCandidates(a, kind) {
  const L = a.L; const out = [];
  const meta = await src().dictMeta(L);
  if (L === 'ar' && meta && meta.names && !arNames) {
    const d = await dict(L);
    if (d) { arNames = new Set(); const byId = new Map(d.rows.map(r => [r[0], r])); for (const di of meta.names) { const r = byId.get(meta.docs[di]); if (r) for (const k of r[2].split('|')) { const w = k.replace(/^!/, ''); if (w && !w.includes(' ')) arNames.add(w); } } }
  }
  const named = await entriesIn(a.question, L);
  const hits = await indexHits(a, meta, (i) => src().dictShard(L, i), 5);
  const ids = [...new Set([...named.map(x => x.id), ...hits.map(h => meta.docs[h.d])])].slice(0, 7);
  for (const id of ids) {
    const e = await entryText(L, id); if (!e) continue;
    // a sentence of the entry on a name the question gives counts that name as found ("Moses' brother" in "Moses")
    const nm = named.find(x => x.id === id);
    const implied = nm ? a.terms.filter(t => t.alts.some(f => dictKey(f, L) === nm.key || Q.flat(nm.key).includes(' ' + f + ' '))) : [];
    const ss = sentences(e.plain);
    ss.slice(0, 40).forEach((s, i) => {
      const titled = Q.flat(e.title);
      const bonus = a.terms.some(t => Q.holds(titled, t, L)) ? 1.1 : 1;
      const r = rate(s, a, kind, 'dict', { implied, bonus: bonus * (i < 3 ? 1.05 : 1), meta: { id, title: e.title, ctx: ss, at: i } });
      if (r) out.push(r);
    });
  }
  return out.sort((x, y) => y.score - x.score);
}

// The church books (Library): the chapters that hold most of the question's words (a word in the chapter's title counts
// more), cut into sentences.
async function libraryCandidates(a, kind) {
  const L = a.L;
  const meta = await src().libMeta(L); if (!meta) return [];
  const hits = await indexHits(a, meta, (i) => src().libShard(L, i), 10, true);
  const cat = await src().libCatalog(L);
  const docs = hits.map(h => ({ ...h, id: meta.docs[h.d][0], n: meta.docs[h.d][1] }));
  const bks = new Map(await Promise.all([...new Set(docs.map(x => x.id))].map(async id => [id, await src().libBook(L, id)])));
  for (const x of docs) {
    const b = bks.get(x.id); const title = Q.flat(((b && b.t) || '') + ' ' + ((b && b.ch[x.n - 1] && b.ch[x.n - 1].t) || ''));
    const inTitle = a.terms.filter(t => Q.holds(title, t, L)).length;
    x.s *= (1 + 1.2 * Math.max(inTitle, x.inTitle)) / (1 + 1.2 * x.inTitle); // the title read with every form of the words
    x.title = b && b.ch[x.n - 1] ? b.ch[x.n - 1].t : ''; x.book = b ? b.t : ''; x.by = (cat && cat.books[x.id] && cat.books[x.id].a) || (b && b.a) || '';
    x.titleHits = Math.max(inTitle, x.inTitle);
  }
  docs.sort((p, q) => q.s - p.s);
  const out = [];
  for (const x of docs.slice(0, 4)) {
    const c = await src().libChapter(L, x.id, x.n); if (!c) continue;
    const ss = sentences(pure(plainOf(c.html), L));
    ss.forEach((s, i) => {
      const r = rate(s, a, kind, 'lib', { bonus: 1 + 0.15 * x.titleHits, meta: { id: x.id, n: x.n, title: x.title, book: x.book, by: x.by, ctx: ss, at: i } });
      if (r) out.push(r);
    });
  }
  return out.sort((x, y) => y.score - x.score);
}

// ---------- naming where a sentence comes from ----------
function cite(r, L) {
  const N = NAMES();
  if (r.from === 'bible') return refText(r.b, r.c, r.v, r.end, L);
  if (r.from === 'comm') return `${(N[r.author] || {})[L] || r.author}${L === 'ar' ? '، ' : ', '}${r.chapter === 0 ? `${bookName(r.book, L)} (${T[L].intro})` : refText(r.book, r.chapter, null, null, L)}`;
  if (r.from === 'dict') return `${L === 'ar' ? 'قاموس الكتاب المقدس' : 'Easton\'s Bible Dictionary'}: ${r.title}`;
  if (r.from === 'lib') return [r.by, r.book, r.title && r.title !== r.book ? r.title : ''].filter(Boolean).join(L === 'ar' ? '، ' : ', ');
  return '';
}
function sourceOf(r, L) {
  if (r.from === 'comm') return { author: r.author, book: r.book, chapter: r.chapter, why: 'answer' };
  if (r.from === 'bible') return { kind: 'bible', book: r.b, chapter: r.c, verse: r.v };
  if (r.from === 'dict') return { kind: 'dict', lang: L, id: r.id, title: r.title };
  if (r.from === 'lib') return { kind: 'library', lang: L, id: r.id, n: r.n, title: r.title || r.book, by: r.by };
  return null;
}
const sameSource = (x, y) => x.from === y.from && (x.from === 'bible' ? x.b === y.b && x.c === y.c && Math.abs(x.v - y.v) <= 2 : x.from === 'comm' ? x.author === y.author && x.book === y.book && x.chapter === y.chapter : x.id === y.id && x.n === y.n);
// the lead sentence and the one after it when the lead is short or runs on
function withNext(r, max = 2) {
  if (!r.ctx) return r.text;
  let s = r.text; let i = r.at;
  while (i + 1 < r.ctx.length && max-- > 1 && (s.length < 110 || /[:،,]$/.test(s))) s += ' ' + r.ctx[++i];
  // not ending on a line that only announces a list ("This was proven by the following:")
  return s.replace(/\s+(?:This|These|It|As|وهذا|وذلك|كما)\b[^.!?؟]{0,60}(?:following|follows|below|التالي|الآتي|يلي|التالية|الآتية)[^.!?؟]{0,20}:\s*$/i, '');
}

// ---------- the kinds of question ----------
const FACET = {
  author: { q: { en: /\b(who (wrote|authored|penned)|who is the (author|writer)|author of|writer of|written by)\b/, ar: /(من كاتب|من هو كاتب|من الذي كتب|من كتب|كاتب (سفر|رساله|الرساله|انجيل)|مولف)/ }, h: { en: /writer|author|wrote/i, ar: /كاتب|الكاتب|كتبها|من الذي كتب|من كتب/ } },
  place: { q: { en: /\bwhere\b.*\b(writ|wrote|was he|were they)|\bplace of (writing|composition)/, ar: /(اين|مكان) .*(كتب|كتابه|كان)/ }, h: { en: /place|where/i, ar: /مكان/ } },
  date: { q: { en: /\bwhen\b.*\b(writ|wrote|composed)|\bdate of (writing|the book|the epistle)/, ar: /(متي|زمن|تاريخ|اي سنه).*(كتب|كتابه)/ }, h: { en: /date|time of writing|when/i, ar: /زمن|تاريخ|متي/ } },
  to: { q: { en: /\bto whom\b|\brecipients?\b|\baddressed to\b|\bwritten to\b/, ar: /(لمن|الي من|المرسل اليهم|كتبت الي|ارسلت الي)/ }, h: { en: /to whom|recipient|addressed/i, ar: /لمن|المرسل|الي من/ } },
  purpose: { q: { en: /\b(purpose|aim) of\b|\bwhy was .* written\b|\breason for writing\b/, ar: /(غرض|اغراض|هدف|غايه|سبب كتابه|لماذا كتب)/ }, h: { en: /purpose|aim|reason|occasion/i, ar: /غرض|اغراض|غايه|هدف|سبب كتابه/ } },
  chapters: { q: { en: /\bhow many chapters\b/, ar: /كم (عدد )?(اصحاح|اصحاحات|الاصحاحات|فصل|فصول)/ } },
};
const facetsOf = (a) => Object.keys(FACET).filter(k => FACET[k].q[a.L].test(Q.norm(a.question)));

// The verse a question is about: "John 3:16", "verse 5 of John 3", the selected verse ("this verse"), or a verse quoted
// in it ("What does 'I am the bread of life' mean?").
function targetVerse({ question, book, chapter, verse }, refs) {
  const all = refs || require('./refs').findRefs(question);
  const withV = all.filter(r => r.verse);
  if (withV.length) return { book: withV[0].book, chapter: withV[0].chapter, verse: withV[0].verse };
  const m = question.match(/(?:\bverses?\s*|\bv\.\s*|الآية\s*|الاية\s*|آية\s*|اية\s*|عدد\s*)(\d{1,3})/i);
  if (m && all.length) return { book: all[0].book, chapter: all[0].chapter, verse: Number(m[1]) };
  if (m && book && chapter) return { book, chapter: Number(chapter), verse: Number(m[1]) };
  if (verse && book && chapter && /\bthis verse\b|\bthe verse\b|هذه الآية|هذه الاية|الآية دي|الاية دي/i.test(question)) return { book, chapter: Number(chapter), verse: Number(verse) };
  return null;
}
async function quotedVerse(a, list) {
  const m = a.question.match(/["“«']([^"”»']{8,120})["”»']/);
  if (!m) return null;
  const p = Q.flat(m[1]);
  if (p.trim().split(' ').length < 3) return null;
  const v = list.find(x => vflat(x).includes(p));
  return v ? { book: v.b, chapter: v.c, verse: v.v } : null;
}

const SUMMARY_CUE = { en: /\b(about|summary|summari[sz]e|theme|main (idea|point|message|subject)|outline|subject|overview|happens|contents?|say|says|teach|teaches)\b/, ar: /(موضوع|ملخص|لخص|عن ماذا|عن ايه|يقول|بيقول|يتكلم|يتحدث|محور|فكره|اشرح|فسر|تفسير|مضمون|محتوي)/ };
// "What is Romans 8 about?": the question's words are only the chapter's name and words that ask what it says
function isChapterQuestion(a, ref) {
  const bookWords = new Set(Q.flat(bookName(ref.book, a.L)).trim().split(' '));
  const rest = a.terms.filter(t => !Q.bookNamed(' ' + t.w + ' ', a.L) && !bookWords.has(t.w) &&!/^(book|gospel|epistle|letter|سفر|انجيل|رساله|الرساله|الانجيل)$/.test(t.w) &&!/^\d+$/.test(t.w) && !(a.L === 'ar' ? Q.arOrdinal(t.w) || t.w === 'عشر' : /^(chapter|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\w+teenth|\w+tieth)$/.test(t.w)) && !SUMMARY_CUE[a.L].test(' ' + t.w + ' '));
  return rest.length === 0;
}
// "who is Melchizedek?", "ما معنى كلمة الإنجيل؟": the names that may be asked about (the most specific reading first)
function entityAsked(a) {
  const q = Q.norm(a.question).replace(/[؟?!.«»"“”]/g, ' ').replace(/\s+/g, ' ').trim();
  const pats = a.L === 'ar'
    ? [/^(?:ما|ماذا) (?:معني|تعني|يعني) (?:كلمه |اسم |لقب )?(.+)$/, /^معني (?:كلمه |اسم )?(.+)$/, /^(.+) (?:يعني|معناها|معناه) (?:ايه|ماذا)$/, /^(?:من|مين) (?:هو|هي|هم|كان|كانت|يكون) (.+)$/, /^(?:من|مين) (.+)$/, /^(?:ما|ماذا|ايه) (?:هو|هي|هم|كان|كانت) (.+)$/]
    : [/^what (?:is|was) the meaning of (?:the (?:word|name|title) )?(.+)$/, /^what does (?:the (?:word|name|title) )?(.+) mean$/, /^(?:the )?meaning of (?:the (?:word|name) )?(.+)$/, /^(?:who|what) (?:is|was|are|were) (?:the |a |an )?(.+)$/];
  const out = [];
  for (const re of pats) { const m = q.match(re); if (m && m[1].split(' ').length <= 4) out.push(m[1].replace(/ (في الكتاب المقدس|in the bible|in scripture)$/, '').trim()); }
  return out;
}

// ---------- answers ----------
// a verse: the verse, then what the pastors say about it in brief
async function verseAnswer(a, tv, opts) {
  const L = a.L; const N = NAMES();
  const ch = await src().chapter(tv.book, tv.chapter);
  const vt = ch && ch.verses[tv.verse - 1];
  if (!vt) return null;
  const parts = []; const sources = [];
  const ref = refText(tv.book, tv.chapter, tv.verse, null, L);
  if (!opts.voice) parts.push(`**${ref}** — ${quote(vt[L], L)}`);
  const vwords = new Set(Q.flat(vt[L]).trim().split(' '));
  const authors = Object.keys(N).sort((x, y) => (y === opts.focus) - (x === opts.focus));
  // the words the question adds to the verse ("what does 'world' mean in John 3:16")
  const extra = { ...a, terms: a.terms.filter(t => !Q.bookNamed(' ' + t.w + ' ', L) && !/^\d+$/.test(t.w) && t.w.length > 2 && !t.alts.some(f => vwords.has(f))) };
  let n = 0; let want = null;
  for (const au of authors) {
    const rec = await src().commentary(L, au, tv.book, tv.chapter);
    let seg = rec && segmentFor(rec, tv.verse);
    if (!rec) continue;
    // a section that is only a heading (some English chapters are indexed by their outline): the whole chapter
    const whole = !seg || plainOf(seg.html).length < 400;
    if (whole && !seg && rec.verseIndex && rec.verseIndex.length) continue;
    if (whole) seg = { html: rec.html, verses: seg ? seg.verses : [tv.verse, tv.verse] };
    const ss = sentences(pure(plainOf(seg.html), L));
    // leave out the lines that only repeat the verses (all the verses the section explains) and the headings
    const segWords = new Set(vwords);
    if (seg.verses[1] - seg.verses[0] <= 4) for (let k = seg.verses[0]; k <= seg.verses[1]; k++) if (ch.verses[k - 1]) Q.flat(ch.verses[k - 1][L]).trim().split(' ').forEach(w => segWords.add(w));
    const keep = ss.map(s => {
      const w = Q.flat(s).trim().split(' '); const inV = w.filter(x => segWords.has(x)).length;
      // headings, names of the Fathers quoted ("St. John Chrysostom"), questions and short fragments are not the explanation
      const heading = (!/[.!?؟:;،,»”"]$/.test(s.trim()) && s.length < 90) || s.length < 50 || ASKS[L].test(L === 'ar' ? Q.norm(s) : s) || /[?؟]\s*["”»]?$/.test(s);
      return w.length >= 6 && inV / w.length < 0.6 && !/^\d+\s/.test(s) && !heading;
    });
    if (!keep.some(Boolean)) continue;
    // the sentence about this verse: the question's own words, or else the verse's words (in a section on several verses)
    if (!want) { want = extra.terms.length ? extra : { ...a, terms: Q.termsOf(vt[L], L).map(t => ({ ...t })) }; if (!extra.terms.length) await weigh(want); }
    for (const t of want.terms) t.idf = t.idf || 1;
    const scored = ss.map((s, i) => ({ s, i, c: keep[i] && want.terms.length ? Q.cover(s, want).cov : -1 })).filter(x => x.c >= 0);
    // in the whole chapter the verse's own words must be there (and nothing counts for coming first)
    const at = whole ? 0 : 0.004;
    let pick = scored.reduce((p, x) => (x.c - at * x.i > p.c - at * p.i ? x : p), scored[0]);
    if (whole && !(pick.c >= 0.34)) continue;
    if (!(pick.c > 0)) pick = scored[0];
    // with the sentences that follow it in the explanation
    let text = pick.s; let i = pick.i;
    // (past a short line between them: the name of the Father quoted next)
    while (text.length < (n ? 260 : 420)) { if (keep[i + 1]) text += ' ' + ss[++i]; else if (keep[i + 2] && ss[i + 1].length < 40) { i++; text += ' ' + ss[++i]; } else break; }
    const span = whole ? refText(tv.book, tv.chapter, null, null, L) : seg.verses[0] === seg.verses[1] ? refText(tv.book, tv.chapter, seg.verses[0], null, L) : refText(tv.book, tv.chapter, seg.verses[0], seg.verses[1], L);
    if (opts.voice) parts.push(clipAt(text, 600));
    else parts.push(n ? `**${N[au][L]} · ${span}**\n${clipAt(text, 420)}` : `${clipAt(text, 700)} (${N[au][L]}${L === 'ar' ? '، ' : ', '}${span})`);
    sources.push({ author: au, book: tv.book, chapter: tv.chapter, why: 'verse' });
    if (++n >= (opts.voice ? 1 : 3)) break;
  }
  if (!n) parts.push(L === 'ar' ? 'لا يوجد في التفاسير المحفوظة شرح لهذه الآية بعينها.' : 'The stored explanations have no explanation of this verse itself.');
  return { text: parts.join('\n\n'), sources: [{ kind: 'bible', book: tv.book, chapter: tv.chapter, verse: tv.verse }, ...sources], kind: 'verse' };
}

// a chapter: its title and parts as a pastor sets them out, and the first lines of his introduction to it
async function chapterAnswer(a, ref, opts) {
  const L = a.L; const N = NAMES();
  const order = (L === 'ar' ? ['encyclopedia', 'malaty', 'fekry'] : ['malaty']).concat(Object.keys(N));
  const authors = [...new Set(opts.focus ? [opts.focus, ...order] : order)];
  let best = null;
  for (const au of authors) {
    const rec = await src().commentary(L, au, ref.book, ref.chapter); if (!rec) continue;
    const heads = [...rec.html.matchAll(/<h3>([\s\S]*?)<\/h3>/g)].map(m => cleanHeading(m[1], L)).filter(h => h && h.length >= 4 && h.length <= 140 && !BANNER.test(h) && !/^[\d\s.:-]+$/.test(h));
    const uniq = [...new Set(heads)];
    if (uniq.length < 2 && best) continue;
    // the first lines of his introduction (not the comment on the first verses: "ع 1- 2: …", "1 وكان …")
    const intro = sentences(pure(plainOf(rec.html), L)).map(s => s.replace(/^(?:[A-Z][A-Z’'\-]*\s+){3,}(?=[A-Z][a-z])/, ''))
      .filter(s => !BANNER.test(s) && !uniq.some(h => s.startsWith(h)) && s.length > 60 && !/^\d+\s/.test(s) && !/^ع\s*\d/.test(s)).slice(0, 2);
    const cand = { au, heads: uniq.slice(0, 8), intro };
    if (!best || cand.heads.length >= 2 && best.heads.length < 2) best = cand;
    if (best.heads.length >= 2) break;
  }
  if (!best) return null;
  const name = refText(ref.book, ref.chapter, null, null, L);
  // the first heading is the chapter's title when the others are its numbered parts
  const [title, ...partsList] = best.heads.length > 2 ? best.heads : [null, ...best.heads];
  const lines = [];
  lines.push(`**${name}${title ? ` — ${title}` : ''}**`);
  if (partsList.length) lines.push(`${T[L].parts}\n` + partsList.map((h, i) => `${i + 1}. ${h}`).join('\n'));
  if (best.intro.length) lines.push(`${clipAt(best.intro.join(' '), 520)} (${N[best.au][L]}${L === 'ar' ? '، ' : ', '}${name})`);
  if (opts.voice) return { text: [name + (title ? ': ' + title : ''), partsList.join(L === 'ar' ? '، ' : '; ')].filter(Boolean).join('. '), sources: [{ author: best.au, book: ref.book, chapter: ref.chapter, why: 'chapter' }], kind: 'chapter' };
  return { text: lines.join('\n\n'), sources: [{ author: best.au, book: ref.book, chapter: ref.chapter, why: 'chapter' }], kind: 'chapter' };
}

// a book: who wrote it, where, when, to whom, why (from the introductions to it), how many chapters
async function bookAnswer(a, facets, opts) {
  const L = a.L; const N = NAMES(); const id = a.book;
  const bk = books.find(b => b.id === id); if (!bk) return null;
  const out = []; const sources = [];
  // the sentence that names the writer / place / time: the name the passage gives most, and the facet's own word
  const CUE = { author: /\b(is the writer|writer is|wrote it|written by|is the author|author is|was written by|agreed|wrote this|the work of)\b|كاتب|كتب|الكاتب|هو القديس|هو الرسول|هو البشير|هو النبي/, place: /\b(in|at|from) (the (isle|island|city) of )?[A-Z]|\bwritten (at|from|in)\b|كتب.* (في|من)|من (روما|افسس|كورنثوس)|في جزيره|بطمس/, date: /\d{2,4}|\b(year|A\.?D|B\.?C)\b|سنه|عام|م\b/, to: /\b(addressed|written) to\b|\bto the\b|الي|ل(ل)?مسيحيين|للعبرانيين/, purpose: /\b(to|that|because|purpose|design|object)\b|لكي|لان|بسبب|يثبت/ };
  // the book's own name may be the answer (Luke wrote Luke): it is not left out as a word of the question
  const own = Q.flat(bookName(id, L));
  const an = { ...a, question: Q.flat(a.question).replace(own, ' '), terms: a.terms.filter(t => !own.includes(' ' + t.w + ' ')) };
  if (L === 'en') an.question = a.question.replace(new RegExp(`\\b${Q.esc(bookName(id, L))}\\b`, 'gi'), ' ');
  const nm = (s) => namesIn(s, an);
  const pick = (ss, f, limit = 10) => {
    const count = new Map();
    for (const s of ss) for (const n of nm(s)) count.set(n, (count.get(n) || 0) + 1);
    const top = [...count.entries()].sort((x, y) => y[1] - x[1])[0];
    // (a section that opens with a name opens with the answer: "كاتبه: لوقا، …")
    const scored = ss.slice(0, limit).map((s, i) => ({ s, i, v: (CUE[f].test(L === 'ar' ? Q.norm(s) : s) ? 2 : 0) + (top && f !== 'date' && nm(s).includes(top[0]) ? 2 : 0) + (i === 0 && f === 'author' && nm(s).length ? 1.5 : 0) - i * 0.25 }));
    scored.sort((x, y) => y.v - x.v);
    return scored[0] && scored[0].v > 0 ? withNext({ text: scored[0].s, ctx: ss, at: scored[0].i }) : null;
  };
  for (const f of facets) {
    if (f === 'chapters') { out.push(`**${T[L].chapters(bookName(id, L), bk.chapters)}**`); continue; }
    let found = null;
    const order = (L === 'ar' ? ['encyclopedia', 'malaty', 'fekry'] : ['malaty']).concat(Object.keys(N));
    for (const au of [...new Set(order)]) {
      const rec = await src().commentary(L, au, id, 0); if (!rec) continue;
      const blocks = [...rec.html.matchAll(/<(h3|p)>([\s\S]*?)<\/\1>/g)].map(m => ({ h: m[1] === 'h3', t: m[2] }));
      const at = blocks.findIndex(b => b.h && FACET[f].h[L].test(Q.norm(plainOf(b.t))) && plainOf(b.t).length < 90);
      if (at < 0) continue;
      const body = []; for (let i = at + 1; i < blocks.length && !blocks[i].h && body.length < 12; i++) body.push(plainOf(blocks[i].t));
      const ss = sentences(pure(body.join('\n'), L)); if (!ss.length) continue;
      const text = pick(ss, f) || withNext({ text: ss[0], ctx: ss, at: 0 });
      found = { text, cite: `${N[au][L]}${L === 'ar' ? '، ' : ', '}${bookName(id, L)} — ${T[L].intro}`, source: { author: au, book: id, chapter: 0, why: 'book' } };
      break;
    }
    // no introduction says it: the Bible dictionary's article on the book ("Luke, Gospel according to", "إنجيل لوقا")
    if (!found) {
      const ent = await bookEntry(id, L);
      const e = ent && await entryText(L, ent.id);
      const text = e && pick(sentences(e.plain), f, 40);
      if (text) found = { text, cite: `${L === 'ar' ? 'قاموس الكتاب المقدس' : 'Easton\'s Bible Dictionary'}: ${e.title.split('|')[0].trim()}`, source: { kind: 'dict', lang: L, id: ent.id, title: e.title } };
    }
    if (found) {
      out.push(`**${clipAt(found.text, 420)}** (${found.cite})`);
      if (!sources.some(s => JSON.stringify(s) === JSON.stringify(found.source))) sources.push(found.source);
    }
  }
  if (!out.length) return null;
  return { text: out.join('\n\n'), sources, kind: 'book' };
}
// The dictionary's article on a book of the Bible: "Hebrews, Epistle to", "Luke, Gospel according to", "Genesis";
// in Arabic the entry named with "سفر" / "إنجيل" / "رسالة" and the book's name.
async function bookEntry(id, L) {
  const d = await dict(L); if (!d) return null;
  const name = dictKey(bookName(id, L), L).replace(/^ال/, '');
  let best = null;
  d.rows.forEach((r) => {
    const k = r[2].split('|')[0].replace(/^!/, '');
    const ok = L === 'en' ? k === name || (k.startsWith(name + ' ') && / (epistle|epistles|gospel|book|books)\b/.test(k))
      : k.includes(name) && /(سفر|انجيل|رساله|رسالتا|اسفار)/.test(k);
    const isBook = L === 'en' ? / (epistle|epistles|gospel|book|books)\b/.test(k) : true;
    if (ok && (!best || isBook > best.isBook || (isBook === best.isBook && k.length < best.k.length))) best = { id: r[0], k, isBook };
  });
  return best;
}

// who / what is X: the dictionary's entry, and a verse that names X
async function entityAnswer(a, ent, opts) {
  const L = a.L;
  const e = await entryText(L, ent.id); if (!e) return null;
  const ss = sentences(e.plain); if (!ss.length) return null;
  let lead = ss[0]; let i = 0;
  while (lead.length < 160 && i + 1 < ss.length && i < 2) lead += ' ' + ss[++i];
  const parts = [`**${e.title.split('|')[0].trim()}**: ${clipAt(lead, 520)} (${L === 'ar' ? 'قاموس الكتاب المقدس' : 'Easton\'s Bible Dictionary'})`];
  const sources = [{ kind: 'dict', lang: L, id: ent.id, title: e.title }];
  // a verse the entry points to that names it (the Arabic entries' references are checked against the verse's words)
  const name = Q.flat(ent.key || e.title).trim().split(' ').sort((x, y) => y.length - x.length)[0];
  for (const m of e.html.matchAll(/data-v="([^"]+)"/g)) {
    const [b, c, v] = m[1].split('.'); const tries = [[Number(c), Number(v)], [Number(v), Number(c)]];
    let hit = null;
    for (const [cc, vv] of tries) { const t = cc && vv ? await verseText(b, cc, vv, L) : ''; if (t && Q.flat(t).includes(L === 'ar' ? Q.arCore(name) : name.slice(0, Math.max(4, name.length - 2)))) { hit = { b, c: cc, v: vv, t }; break; } }
    if (hit) { if (!opts.voice) parts.push(`**${refText(hit.b, hit.c, hit.v, null, L)}** — ${quote(hit.t, L)}`); sources.push({ kind: 'bible', book: hit.b, chapter: hit.c, verse: hit.v }); break; }
  }
  if (opts.voice) return { text: clipAt(lead, 500), sources, kind: 'entity' };
  return { text: parts.join('\n\n'), sources, kind: 'entity' };
}

// The names a sentence gives that the question does not (English: capitalised words; Arabic: the dictionary's names).
// Not the names inside references ("(Luke 1:5)", "Gen. 14:18", "(لو 1: 5)"), nor the question's own words in other forms.
function namesIn(text, a) {
  text = String(text).replace(/\([^()]*\d[^()]*\)/g, ' ').replace(/\b[1-3]?\s?[A-Z][a-z]+\.?\s+\d+\s*[:.]\s*\d+/g, ' ');
  const asked = new Set(a.terms.flatMap(t => t.alts.flatMap(f => f.replace(/^=/, '').split(' '))));
  if (a.L === 'en') return Q.newNames(text, a.question).map(w => w.toLowerCase()).filter(w => !asked.has(w) && !asked.has(Q.enStem(w)) && (!enNames || enNames.has(w)));
  if (!arNames) return [];
  const q = Q.flat(a.question);
  const out = [];
  const toks = Q.flat(text).trim().split(' ');
  const bare = (w) => w.replace(/^(و|ف|ب|ل|ال|وال|بال|لل)(?=...)/, '');
  toks.forEach((w, i) => {
    // two-word names first ("بيت لحم")
    const two = i + 1 < toks.length ? bare(w) + ' ' + toks[i + 1] : '';
    const k = two && arNames.has(two) ? two : arNames.has(w) ? w : arNames.has(bare(w)) ? bare(w) : null;
    if (k && k.length >= 3 && !q.includes(' ' + k + ' ') && !asked.has(k) && !asked.has(w) && !out.includes(k)) out.push(k);
  });
  return out;
}
// English names: the words the KJV writes only with a capital ("John", "Bethlehem"; not "Supper", "Spirit", "God")
let enNames = null;
async function loadEnNames() {
  const list = await src().verses('en');
  const cap = new Set(), low = new Set();
  for (const v of list) (v.t.match(/[A-Za-z][a-z']+/g) || []).forEach((w, i) => { const k = w.toLowerCase().replace(/'s?$/, ''); if (/^[A-Z]/.test(w)) { if (i > 0) cap.add(k); } else low.add(k); });
  enNames = new Set([...cap].filter(k => !low.has(k)));
}
async function loadNames(L) {
  if (L === 'en' && !enNames) return loadEnNames();
  if (L !== 'ar' || arNames) return;
  const [meta, d] = await Promise.all([src().dictMeta(L), dict(L)]);
  if (!meta || !meta.names || !d) return;
  arNames = new Set(); const byId = new Map(d.rows.map(r => [r[0], r]));
  for (const di of meta.names) { const r = byId.get(meta.docs[di]); if (r) for (const k of r[2].split('|')) { const w = k.replace(/^!/, ''); if (w && w.split(' ').length <= 2 && !k.startsWith('!')) arNames.add(w); } }
}
// What a candidate answers with, for questions that ask for a number or a name: [{ key, w }]
function answerKeys(r, a) {
  const toks = Q.flat(r.text).trim().split(' ');
  if (a.wh === 'howmany' || a.wh === 'howold') {
    // the number next to the thing counted ("three days", "اربعين يوما") counts fully, any other number a little
    // ("one" is mostly "one of …": it counts little)
    // (and near the question's other words: "it rained forty days", not "for yet seven days, and I will cause it to rain")
    const unit = a.unit ? Q.positions(toks, a.unit, a.L) : [];
    const other = a.terms.filter(t => t !== a.unit).flatMap(t => Q.positions(toks, t, a.L));
    return Q.numbersIn(toks, a.L).map(n => ({ key: String(n.value),
      w: (!a.unit || unit.some(p => p >= n.at - 3 && p <= n.end + 3) ? 1 : 0.25) * (n.value === 1 ? 0.3 : 1) * (!other.length || other.some(p => Math.abs(p - n.at) <= 6) ? 1 : 0.6) }));
  }
  if (a.wh === 'who' || a.wh === 'where') {
    // a name just before or after the question's own words ("Judas, which betrayed him", "Saul the first king of
    // Israel") counts fully; a name between them is part of them ("the first year of Asa king of Judah"): little
    const at = a.terms.filter(t => !t.alts.includes('jesus') && !t.alts.includes('المسيح')).flatMap(t => Q.positions(toks, t, a.L)).sort((x, y) => x - y);
    const ks = namesIn(r.text, a).map(k => {
      const first = k.split(' ')[0];
      const p = toks.findIndex(w => w === first || w.replace(/^(و|ف|ب|ل|ال|وال|بال|لل)/, '') === first);
      // "where": a place, after "in / at / from / to" ("في بيت لحم", "ببيت لحم")
      if (a.wh === 'where' && !(a.L === 'en' ? /^(in|at|from|to|into|unto|of|near)$/.test(toks[p - 1] || '') : /^(في|الي|من|عند|قرب)$/.test(toks[p - 1] || '') || /^(ب|في)/.test(toks[p] || '') && toks[p] !== first)) return { key: k, w: 0.1 };
      const inside = at.some((x, i) => at.slice(i + 1).some(y => x < p && p < y && y - x <= 6));
      // right before or after the question's words in one run: the strongest
      if (r.chain && !inside && ((p < r.chain[0] && r.chain[0] - p <= 3) || (p > r.chain[1] && p - r.chain[1] <= 3))) return { key: k, w: 1.5 };
      return { key: k, w: inside ? 0.2 : at.some(x => Math.abs(x - p) <= 3) ? 1 : 0.3 };
    });
    // a dictionary entry on a person or place answers with its own name ("Saul", "Elisabeth")
    if (r.from === 'dict' && r.title) {
      const t = Q.flat(r.title.split('|')[0]).trim().split(' ')[0];
      if (t && !Q.flat(a.question).includes(' ' + t + ' ') && (a.L === 'ar' ? arNames && arNames.has(t) : !enNames || enNames.has(t))) ks.push({ key: t, w: 1 });
    }
    return ks;
  }
  return [];
}
// The answer's own words in bold inside the sentence that gives it ("… be **three days** and three nights …").
function highlight(text, key, a) {
  if (!key) return text;
  const words = text.split(/(\s+)/); // words and the spaces between them
  const idx = []; words.forEach((w, i) => { if (w.trim()) idx.push(i); });
  const toks = idx.map(i => Q.flat(words[i]).trim().split(' ')[0] || '');
  let from = -1, to = -1;
  if (/^\d+$/.test(key)) { const n = Q.numbersIn(toks, a.L).find(x => String(x.value) === key); if (n) { from = n.at; to = n.end; } }
  else { const ws = key.split(' '); from = toks.findIndex(w => w === ws[0] || w.replace(/^(و|ف|ب|ل|ال|وال|بال|لل)/, '') === ws[0]); to = from < 0 ? -1 : Math.min(toks.length - 1, from + ws.length - 1); }
  if (from < 0) return text;
  const head = words[idx[from]].match(/^[^\p{L}\p{N}]*/u)[0], tail = words[idx[to]].match(/[^\p{L}\p{N}]*$/u)[0];
  words[idx[from]] = head + '**' + words[idx[from]].slice(head.length);
  words[idx[to]] = words[idx[to]].slice(0, words[idx[to]].length - tail.length) + '**' + tail;
  return words.join('');
}
// the number or name most of the good candidates give
function vote(all, a) {
  if (!['howmany', 'howold', 'who', 'where'].includes(a.wh)) return null;
  const tally = new Map(); const seen = new Map();
  const pairs = Math.max(1, a.terms.length - 1);
  const said = new Set(); // the same words quoted again (a verse quoted in an explanation) vote once
  for (const r of all.filter(r => r.cov >= 0.55).slice(0, 30)) {
    const sig = Q.flat(r.text).replace(/\d+/g, '').replace(/\s+/g, ' ').trim().slice(0, 50);
    if (said.has(sig)) { r.keys = []; continue; }
    said.add(sig);
    const best = new Map();
    for (const { key, w } of answerKeys(r, a)) best.set(key, Math.max(best.get(key) || 0, w));
    r.keys = [...best.keys()];
    // a sentence that has the question's words in the question's order ("the first king of Israel") is better
    // evidence; so is the verse that gives a whole life ("all the days of Methuselah were …")
    const weight = r.score * (r.chain ? 2 : 0.3 + 0.7 * r.near / pairs) * (r.lifespan ? 2.5 : 1);
    for (const [k, w] of best) { tally.set(k, (tally.get(k) || 0) + weight * w); seen.set(k, (seen.get(k) || 0) + 1); }
  }
  const top = [...tally.entries()].sort((x, y) => y[1] - x[1]);
  if (!top.length || !(top[0][1] > 0)) return null;
  // how sure: the share of the votes, and more than one sentence giving it
  const sum = top.reduce((s, x) => s + x[1], 0);
  const n0 = seen.get(top[0][0]), n1 = top[1] ? seen.get(top[1][0]) : 0;
  a.tally = top.slice(0, 5);
  a.consensus = n0 >= 2 && (top[0][1] / sum >= 0.4 || !top[1] || top[0][1] >= 1.6 * top[1][1] || (n0 >= 4 && n0 >= 2 * n1));
  return top[0][0];
}

// a fact or a teaching: the best sentence from every place, the best one first
async function searchAnswer(a, kind, list, opts) {
  const L = a.L;
  const [bible, comm, dic, lib] = await Promise.all([
    bibleCandidates(a, kind, list),
    commentaryCandidates(a, kind, 12),
    dictCandidates(a, kind).catch(() => []),
    kind === 'topic' || a.wh === 'why' ? libraryCandidates(a, kind).catch(() => []) : Promise.resolve([]),
  ]);
  // (equal scores: the shorter sentence, it says it more plainly)
  const order = (x, y) => y.score - x.score || x.text.length - y.text.length;
  let all = [...bible, ...comm, ...dic, ...lib].sort(order);
  // what most of them agree on (a number, a name) puts forward the sentences that give it
  const voted = vote(all, a);
  if (voted) all = all.map(r => (r.keys && r.keys.includes(voted) ? { ...r, score: r.score * 1.4, agreed: true } : r)).sort(order);
  // the best passages, for an AI engine to read (lib/ai.js)
  if (opts.collect) for (const r of all.filter((r, i) => all.findIndex(x => sameSource(x, r)) === i).slice(0, 10)) opts.collect.push({ cite: cite(r, L), text: r.from === 'bible' ? r.text : withNext(r), from: r.from });
  if (opts.trace) opts.trace.push(...all.slice(0, 12).map(r => ({ from: r.from, score: +r.score.toFixed(3), cov: +r.cov.toFixed(2), near: r.near, keys: r.keys, text: r.text.slice(0, 140) })), { voted });
  // the lead gives the agreed number or name, unless only a much weaker sentence gives it; among those, one that
  // names the question's subject ("Jesus" in "how many days was Jesus in the tomb") rather than only its other words
  const subject = a.terms.find(t => t.alts.includes('jesus') || t.alts.includes('المسيح') || (a.L === 'en' ? new RegExp(`\\b${Q.esc(t.w)}`, 'i').test(a.question) && /[A-Z]/.test((a.question.match(new RegExp(`\\b${Q.esc(t.w)}`, 'i')) || [''])[0][0]) : arNames && arNames.has(t.w)));
  const named = (r) => (subject && Q.holds(Q.flat(r.text), subject, a.L) ? 1.5 : 1);
  const agreed = voted && all.filter(r => r.agreed && r.score >= all[0].score * 0.5).sort((x, y) => y.score * named(y) - x.score * named(x))[0];
  const best = agreed || all[0];
  if (opts.trace) opts.trace.push({ tally: a.tally, consensus: a.consensus, best: best && best.text.slice(0, 60) });
  const sure = best && ((best.cov >= 0.6 && best.score >= 0.32) || (best.agreed && a.consensus && best.cov >= 0.5));
  const out = []; const sources = []; const used = [];
  const add = async (r, label, lead) => {
    let text = r.from === 'bible' ? null : withNext(r);
    if (r.from === 'bible') { const s = await verseSpan(r, L); r.end = s.end; text = s.text; }
    // a dictionary entry answering "who": its name first ("Saul: the first king of Israel …")
    if (r.from === 'dict' && (a.wh === 'who' || a.wh === 'where') && r.title && !Q.flat(text).includes(Q.flat(r.title.split('|')[0]))) text = `${r.title.split('|')[0].trim()}: ${text}`;
    // the lead: the number or name that answers in bold inside it, or the whole sentence in bold
    const mark = lead && voted && r.keys && r.keys.includes(voted);
    const t = mark ? highlight(r.from === 'bible' ? text : clipAt(text, 520), voted, a) : r.from === 'bible' ? text : clipAt(text, 520);
    const body = r.from === 'bible' ? `**${cite(r, L)}** — ${quote(t, L)}`
      : `${label ? `**${label}:** ` : ''}${lead && !mark ? `**${t}**` : t} (${cite(r, L)})`;
    out.push(body); used.push(r); const s = sourceOf(r, L); if (s) sources.push(s);
  };
  if (!sure) {
    if (!best || best.cov < 0.34) return { text: `${T[L].none}`, sources: [], kind: 'none' };
    out.push(T[L].none + (opts.voice ? '' : ' ' + T[L].near));
    for (const r of all.filter((r, i) => all.findIndex(x => sameSource(x, r)) === i).slice(0, opts.voice ? 1 : 2)) await add(r);
    return { text: out.join('\n\n'), sources, kind: 'unsure' };
  }
  await add(best, null, true);
  if (opts.voice) return { text: out[0].replace(/\*\*/g, ''), sources, kind };
  // then what the other places say, when it bears on the question too (and gives the same number or name)
  // (and names the question's subject when the lead does)
  const keepsSubject = (r) => named(best) === 1 || named(r) > 1;
  const next = (from) => all.find(r => r.from === from && !used.some(u => sameSource(u, r)) && r.cov >= 0.6 && (r.near >= 1 || r.cov >= 0.8) && r.score >= best.score * 0.5 && (!voted || (r.keys && r.keys.includes(voted))) && keepsSubject(r));
  const verse = best.from !== 'bible' ? next('bible') : null;
  if (verse) await add(verse);
  for (const from of ['comm', 'lib', 'dict']) {
    if (from === best.from) continue;
    const r = next(from); if (r) { await add(r, { comm: T[L].expl, lib: T[L].lib, dict: T[L].dict }[from]); break; }
  }
  if (best.from === 'bible') { const v2 = all.find(r => r.from === 'bible' && !used.some(u => sameSource(u, r)) && r.score >= best.score * 0.8 && r.cov >= Math.max(0.6, best.cov - 0.1) && (!voted || (r.keys && r.keys.includes(voted))) && keepsSubject(r)); if (v2) await add(v2); }
  return { text: out.join('\n\n'), sources, kind };
}

// The whole answer. ctx: { question, book, chapter, verse, lang, author (the pastor the reader is reading), voice }
async function answer({ question, book, chapter, verse, lang, author, voice = false, trace = null, collect = null }) {
  const a = Q.read(question, { book, chapter, verse, lang });
  const opts = { voice, trace, collect, focus: commentary.AUTHORS[author] ? author : namedPastor(question) };
  const list = await weigh(a);
  await loadNames(a.L).catch(() => {});
  if (a.wh === 'howmany' || a.wh === 'howold') {
    const q = Q.flat(question).trim().split(' ');
    const at = q.findIndex(w => (a.L === 'ar' ? w === 'كم' : /^(many|much|old|long)$/.test(w)));
    a.unit = at >= 0 ? a.terms.find(t => q.slice(at + 1).some(w => t.alts.includes(w) || w === t.w)) : null;
    if (a.wh === 'howold' && !a.unit) a.unit = { w: 'years', alts: a.L === 'ar' ? ['سنه', 'سنين', 'عاما'] : ['years', 'year', 'old'] };
  }
  // the question's own words first; with none (e.g. "explain this verse"), the open chapter
  const tv = targetVerse({ question, book, chapter, verse }, a.refs) || (a.wh === 'explain' || a.wh === 'what' ? await quotedVerse(a, list) : null);
  const facets = facetsOf(a);
  if (facets.length && a.book && !a.refs.length) { const r = await bookAnswer(a, facets, opts); if (r) return r; }
  if (tv) { const r = await verseAnswer(a, tv, opts); if (r) return r; }
  const chRef = a.refs.find(r => !r.verse);
  if (chRef && isChapterQuestion(a, chRef)) { const r = await chapterAnswer(a, chRef, opts); if (r) return r; }
  a.focus = opts.focus;
  if (chRef) a.scope = chRef;
  else if (book && chapter != null && !a.refs.length) a.scope = { book, chapter: Number(chapter) };
  for (const name of entityAsked(a)) { const ent = await entryNamed(name, a.L); if (ent) { const r = await entityAnswer(a, { ...ent, key: dictKey(name, a.L) }, opts); if (r) return r; } }
  const kind = ['howmany', 'howold', 'who', 'where', 'when'].includes(a.wh) ? 'fact' : 'topic';
  if (!a.terms.length) return { text: T[a.L].none, sources: [], kind: 'none' };
  return searchAnswer(a, kind, list, opts);
}
function namedPastor(q) {
  const t = String(q || '').toLowerCase();
  return Object.keys(commentary.AUTHORS).find(id => (commentary.AUTHORS[id].aka || []).some(w => t.includes(w))) || null;
}

// What an AI engine is given besides the explanations: the built-in answer (a draft) and the best passages it weighed.
async function evidence(params) {
  const collect = [];
  const r = await answer({ ...params, voice: false, collect });
  return { draft: r.kind === 'none' || r.kind === 'unsure' ? '' : r.text, items: collect, kind: r.kind };
}

module.exports = { answer, evidence, source: () => src(), setSource, targetVerse, plainOf, sentences, pure, entityAsked, isChapterQuestion, facetsOf, entryNamed };
