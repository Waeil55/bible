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
    // not after an abbreviation ("St. Paul", "1 Sam. 8", "cf."); after a quotation that ends one ("… their visitation.” But")
    const parts = para.split(/(?<=[.!?؟])\s+(?=\S)|(?<=[.!?؟]["”’»)])\s+(?=[^\sa-z])/).reduce((acc, p) => {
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
  // (nor a footnote's tail, "p. 579.) and …", nor a sentence the edition broke with the titles of the Fathers' works:
  // "tears ran St Augustine: On the Gospel of St John, tractate 49:18 … down His face")
  return out.map(s => s.replace(/^\s*(?:[+*•]|\d{1,4}\s*[-.)]|\d{3,4}(?=\s+\p{Lu}))\s*/u, '').replace(/^[^=.]{2,40}=\s*(?=\S)/, ''))
    .filter(s => s.replace(/[^\p{L}]/gu, '').length >= 12 && !/^(?:pp?|vol|col|ibid)\.?\s*\d/i.test(s) && (s.replace(/\([^()]*\)/g, '').match(/\d+\s*:\s*\d+/g) || []).length < 3);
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
    // (and which verses hold it: t.in[i] for list[i])
    let df = 0; t.in = new Uint8Array(list.length);
    list.forEach((v, i) => { if (Q.holds(vflat(v), t, a.L, true)) { df++; t.in[i] = 1; } });
    t.df = df; t.idf = Math.log(1 + N / (1 + df));
  }
  return list;
}

// ---------- scoring a sentence as an answer ----------
const PRIOR = { fact: { bible: 1, dict: 0.93, comm: 0.86, lib: 0.8 }, topic: { bible: 0.8, dict: 0.85, comm: 1, lib: 1 } };
let arNames = null; // Arabic dictionary entries that are names (people, places)
const WHY = {
  ar: { strong: /^(لكي|كي|لان|لانه|لانها|لانهم|لاننا|لاجل|اجل|سبب|السبب|بسبب|غايه|هدف)$|^ل[يتن][^ ]{2,}/, weak: /^حتي$/ },
  en: { strong: /^(because|order|purpose|reason|reasons|account|therefore|sake)$/, weak: /^(so|save|redeem|restore|salvation|show|reveal|declare|manifest|testimony)$/ },
};
function fit(text, c, a) {
  const L = a.L;
  if (a.wh === 'howmany' || a.wh === 'howold') return Q.hasNumber(c.toks ? ' ' + c.toks.join(' ') + ' ' : Q.flat(text), L) ? 1.12 : 0.35;
  if (a.wh === 'who') {
    const names = namesIn(text, a).length;
    return names ? 1.08 + 0.03 * Math.min(3, names) : 0.8;
  }
  if (a.wh === 'where') {
    // a sentence that names a place as a place answers "where" ("in Bethlehem", "a place called Golgotha"); one with
    // no place in it does not ("the enemies of the cross of Christ")
    const places = placesIn(text, a).length;
    return places ? 1.12 * (1 + 0.04 * Math.min(3, places - 1)) : 0.8;
  }
  if (a.wh === 'when') return Q.hasNumber(Q.flat(text), L) || /\b(year|day|night|hour|after|before|when|while)\b|(سنه|يوم|ليله|ساعه|بعد|قبل|عندما|حين|لما)/.test(Q.norm(text)) ? 1.05 : 0.85;
  if (a.wh === 'why') {
    // the reason given right by the question's words ("تجسد ابن الله ليعيد الصورة", "He became man to save us"); a word
    // that says "because" ("لأنه", "on account of") says it more surely than one that may ("ليشرب", "حتى", "to show"),
    // and two reasons more than one
    const toks = c.toks || Q.flat(text).trim().split(' ');
    const at = a.terms.flatMap(t => Q.positions(toks, t, L));
    // (the reason may follow what it explains: "to fast on the fourth and sixth days of the week; the former on account
    // of His being betrayed")
    const by = (re) => toks.map((w, i) => (re.test(w) ? i : -1)).filter(i => i >= 0 && at.some(p => Math.abs(i - p) <= 6 || (i > p && i - p <= 10)));
    const strong = by(WHY[L].strong), weak = by(WHY[L].weak);
    if (strong.length) return 1.25 + 0.05 * Math.min(2, toks.filter(w => WHY[L].strong.test(w)).length - 1);
    if (weak.length) return 1.15;
    return Q.hasCause(text, L) ? 1.05 : 0.85;
  }
  // "what is X?" / "ما معنى X؟": a sentence that says what X is: best "X is …" right after the question's words
  // ("the fruit of the Spirit is love, joy, peace …", "ثمر الروح فهو محبة …"), else one that says "is" / "هو" / "means"
  // (the words must open the sentence: "the fruit of the Spirit is …", not "praying to each Person of the Trinity is …")
  // (only little words before them: "حياتنا مع الثالوث القدوس هي …" says what our life is, not what the Trinity is)
  if ((a.wh === 'what' || a.wh === 'explain') && c.chain && c.toks && c.chain[0] <= 2 && c.toks.slice(0, c.chain[0]).every(w => LEAD_WORD[L].test(w) || Q.flat(a.question).includes(' ' + w + ' '))) {
    let j = c.chain[1] + 1; // past references written after the words ("The fruits of the Spirit (Gal. 5:22, 23) are …")
    // (and past the rest of the last words when they are a phrase: the run ends at "holy" of "Holy Ghost")
    const words = new Set(a.terms.flatMap(t => t.alts.flatMap(f => f.replace(/^[=~]/, '').split(' '))));
    while (j < c.toks.length && j - c.chain[1] <= 3 && words.has(c.toks[j])) j++;
    while (j < c.toks.length && j - c.chain[1] <= 24 && (/^\d+$/.test(c.toks[j]) || /^\d+$/.test(c.toks[j + 1] || ''))) j++;
    const nx = (c.toks[j] || '').replace(/^(و|ف)(?=..)/, '');
    // Scripture saying what it is comes first; "what are the X?" is best answered by a list ("love, joy, peace, …")
    const list = /^\s*what are\b/i.test(a.question) && (text.match(/,/g) || []).length >= 3 ? 1.15 : 1;
    // (the dictionary saying what it is is its definition: as good as the pastors')
    if (/^(is|are|was|were|means|signifies|هو|هي|هم|يعني|تعني|اي|معناه)$/.test(nx)) return (c.from === 'bible' ? 1.8 : c.from === 'dict' ? 1.65 : 1.4) * list;
  }
  if (a.wh === 'what' || a.wh === 'explain') return (L === 'en' ? /\b(is|are|was|means|signifies|refers to|is called|is regarded as|that is)\b/i.test(text) : / (هو|هي|هم|يعني|تعني|معناه|معناها|اي|اى|بمعني|المقصود) /.test(Q.flat(text))) ? 1.08 : 0.9;
  return 1;
}
const LEAD_WORD = { en: /^(the|a|an|but|and|now|so|thus|indeed|for|then|this|that|these)$/, ar: /^(ان|انه|اما|و|ف|لكن|اذن|هكذا|اي|ثم|هذا|هذه|فان|وان)$/ };
// a sentence that asks (or starts asking) is not an answer
const ASKS = { en: /^(why|how|what|who|where|when|which|is|are|do|does|did|can|should)\b/i, ar: /^(لماذا|كيف|ما|ماذا|من|اين|متي|هل|لم|اي)\s/ };
// a heading written as a sentence ("Of the Great Week, and on What Account They Enjoin Us to Fast on Wednesday and Friday.")
// (the words that are written with a capital anyway do not count: "Since Christ is God …, therefore the Virgin is the
// Mother of God")
const CAPITAL = /^(God|Christ|Lord|Jesus|Virgin|Mother|Holy|Spirit|Ghost|Father|Son|Church|Saint|Saviour|Savior|Word|Trinity|Gospel|Scriptures?|Apostles?|Lady|Theotokos|Theotocos)$/;
function titleCase(s) {
  const w = (String(s).match(/[A-Za-z][A-Za-z']{3,}/g) || []).slice(1).filter(x => !CAPITAL.test(x) && !(enNames && enNames.has(x.toLowerCase())));
  return w.length >= 4 && w.filter(x => /^[A-Z]/.test(x)).length / w.length >= 0.7;
}
function rate(text, a, kind, from, extra = {}) {
  if (from !== 'bible' && a.L === 'en' && titleCase(text)) return null;
  const c = Q.cover(text, a, extra.implied || [], !!extra.bible, extra.nearby || []);
  c.from = from;
  if (!c.n) return null;
  // (a sentence that ends in ":" is read with the one it opens: "ونحن نرشم الصليب لأنه يمنحنا القوة:")
  const m = extra.meta || {};
  const len = text.length + (/:\s*$/.test(text) && m.ctx ? (m.ctx[m.at + 1] || '').length : 0);
  const asks = /[?؟]\s*["”»]?$/.test(text) || ASKS[a.L].test(a.L === 'ar' ? Q.norm(text) : text);
  const lenFit = (len < 40 ? 0.6 : len > 420 ? 0.85 : 1) * (asks ? 0.5 : 1);
  const score = Math.pow(c.cov, 1.4) * fit(text, c, a) * PRIOR[kind][from] * lenFit * (1 + 0.3 * Math.min(3, c.near)) * (extra.bonus || 1);
  return { text, from, cov: c.cov, n: c.n, near: c.near, chain: c.chain, found: c.found, score, ...extra.meta };
}

// ---------- the places answers come from ----------
// Bible verses that hold most of the question's words (a sentence that runs on into the next verse keeps it).
async function bibleCandidates(a, kind, list, limit = 40) {
  const total = a.terms.reduce((s, t) => s + t.idf, 0) || 1;
  const found = [];
  // a verse that speaks of the question's subject as "he" ("And that he was buried, and that he rose again the third
  // day"): the subject named in the verses just before it (or the next one) counts as there, when the verse names no
  // one else that "he" could be ("he took with him his two sons, Manasseh and Ephraim" is Joseph)
  const subj = a.terms.length >= 2 ? subjectOf(a) : null;
  const holds = (t, i) => (t.in ? t.in[i] === 1 : Q.holds(vflat(list[i]), t, a.L, true));
  const before = (v, i) => [i - 1, i - 2, i - 3, i + 1].some(k => { const x = list[k]; return x && x.b === v.b && x.c === v.c && holds(subj, k); });
  list.forEach((v, i) => {
    let got = 0;
    for (const t of a.terms) if (holds(t, i)) got += t.idf;
    let he = false;
    if (subj && got / total >= 0.3 && !holds(subj, i) && before(v, i) && !othersIn(v.t, a).length) { he = true; got += subj.idf; }
    if (got / total >= 0.45) found.push([v, got, i, he]);
  });
  found.sort((x, y) => y[1] - x[1]);
  const held = new Set(found.map(f => f[2])); // (the verses that hold the question's words themselves)
  const out = [];
  const life = /(كم سنه عاش|كم عاش|كم عمر|how long did .* live|how many years did .* live|how old was .* when (he|she) died)/.test(Q.norm(a.question));
  for (const [v, , i, he] of found.slice(0, 400)) {
    let bonus = 1;
    if (a.scope && v.b === a.scope.book && v.c === a.scope.chapter) bonus *= 1.2;
    const lifespan = life && /(كل ايام|all the days of)/.test(Q.norm(v.t));
    if (lifespan) bonus *= 1.5;
    // a verse is read with the verses around it: "the third day" said of Christ's burial, not of Lazarus or the witnesses
    const around = list.slice(Math.max(0, i - 3), i + 4).filter(x => x.b === v.b && x.c === v.c).map(x => x.t).join(' ');
    const aroundCov = Q.cover(around, a, [], true).cov;
    bonus *= 0.75 + 0.35 * aroundCov;
    const r = rate(v.t, a, kind, 'bible', { bonus, bible: true, nearby: he ? [subj] : [], meta: { b: v.b, c: v.c, v: v.v, lifespan, aroundCov } });
    if (r) out.push(r);
    // "where": the verse that tells it may say "there" and leave the place to the verse after it or before it ("And he
    // was there with the LORD … and he wrote upon the tables … the ten commandments. And it came to pass, when Moses came
    // down from mount Sinai …", Exodus 34:28-29): the two are read together (after a verse that gives the place itself;
    // a verse by it that tells it too is read on its own)
    if (a.wh === 'where' && r && THERE[a.L].test(a.L === 'ar' ? Q.flat(v.t) : v.t) && !placesIn(v.t, a).length) {
      for (const k of [i + 1, i - 1]) {
        const x = list[k]; if (!x || x.b !== v.b || x.c !== v.c || held.has(k) || !placesIn(x.t, a).length) continue;
        const [p, q] = k > i ? [v, x] : [x, v];
        const r2 = rate(p.t + ' ' + q.t, a, kind, 'bible', { bonus: bonus * 0.75, bible: true, meta: { b: v.b, c: v.c, v: p.v, end: q.v, aroundCov, joined: true } });
        if (r2) out.push(r2);
        break;
      }
    }
  }
  out.sort((x, y) => y.score - x.score || x.text.length - y.text.length);
  return out.slice(0, limit);
}
// a place said without its name ("he was there", "صلبوه هناك"; not "there was a man")
const THERE = { en: /\b(?:there|thither)\b(?!\s+(?:was|were|is|are|be|been|came|come|cometh|arose|ariseth|went|shall|will|appeared|fell|met|stood|followed|remaineth|remained)\b)/i, ar: / (?:هناك|هنالك|الي هناك) / };
// the names a text gives as places ("in Bethlehem", "mount Sinai")
function placesIn(text, a) {
  const toks = Q.flat(text).trim().split(' ');
  return namesIn(text, a).filter(k => { const f = k.split(' ')[0]; return isPlace(toks, toks.findIndex(w => w === f || w.replace(/^(و|ف|ب|ل|ال|وال|بال|لل)/, '') === f), f, a.L); });
}
// A verse with the verses that finish its sentence (KJV: the next verse starts in lower case; a verse ending in a comma)
async function verseSpan(r, L) {
  let text = r.text; const from = r.end || r.v; let end = from;
  for (let k = 1; k <= 2; k++) {
    const next = await verseText(r.b, r.c, from + k, L);
    if (!next) break;
    const open = L === 'en' ? /[,;:]$/.test(text.trim()) || /^[a-z]/.test(next) : /[،,:؛]$/.test(text.trim());
    if (!open) break;
    text += ' ' + next; end = from + k;
  }
  return { text, end };
}

// "Why did Jesus weep at the tomb of Lazarus?" asks about something the Bible tells: the verse that tells it (read with
// the verses around it, it holds the question's words: "Jesus wept", John 11:35) is found, and the pastors' explanation
// of that verse gives the reason. Its sentences speak of the verse without repeating the question's words: they count
// as there.
const EVENT_Q = { en: /^\s*why (did|was|were|had)\b/i, ar: /^\s*(لماذا|لما|لم|ليه)\s+(?![يتنا])[^\s]{2,}/ };
// The verses that tell what the question asks about: the verse holds part of the question's words, and the verses
// around it the rest (the names anywhere in the chapter: Lazarus is named at the start of John 11, not by "Jesus wept")
function eventVerses(a, list) {
  const total = a.terms.reduce((s, t) => s + t.idf, 0) || 1;
  const has = a.terms.map(t => t.in || list.map(v => Q.holds(vflat(v), t, a.L, true)));
  // the chapters that name a person the question names
  const chapters = a.terms.map((t, k) => (t.alts.includes('jesus') || t.alts.includes('المسيح') || isName(t, a)) ? new Set(list.filter((v, j) => has[k][j]).map(v => v.b + '.' + v.c)) : null);
  const out = [];
  list.forEach((v, i) => {
    const own = a.terms.reduce((s, t, k) => s + (has[k][i] ? t.idf : 0), 0) / total;
    if (own < 0.3) return;
    let win = 0;
    a.terms.forEach((t, k) => {
      let ok = false;
      for (let j = i - 3; j <= i + 3 && !ok; j++) { const x = list[j]; if (x && x.b === v.b && x.c === v.c && has[k][j]) ok = true; }
      if (!ok && chapters[k]) ok = chapters[k].has(v.b + '.' + v.c);
      if (ok) win += t.idf;
    });
    win /= total;
    if (win >= 0.85) out.push({ b: v.b, c: v.c, v: v.v, text: v.t, own, win });
  });
  // (the fullest first; then the verse that says most of it itself, and the shortest: "Jesus wept")
  return out.sort((x, y) => y.win - x.win || y.own - x.own || x.text.length - y.text.length);
}
// The places of a chapter's explanation that explain a verse (one chapter file may hold several chapters: each place
// on its own)
function segmentParts(rec, v) {
  const idx = rec && rec.verseIndex; if (!idx || !idx.length) return [];
  const spans = idx.map((e, k) => ({ v: e.v, html: rec.html.slice(e.at, k + 1 < idx.length ? idx[k + 1].at : rec.html.length) }));
  return spans.filter(e => e.v.includes(Number(v)));
}
async function eventCandidates(a, kind, list) {
  if (a.wh !== 'why' || !EVENT_Q[a.L].test(Q.norm(a.question)) || a.terms.length < 2) return [];
  const L = a.L; const N = NAMES();
  const events = [];
  for (const e of eventVerses(a, list)) if (events.length < 2 && !events.some(x => x.b === e.b && x.c === e.c && Math.abs(x.v - e.v) <= 3)) events.push(e);
  const out = [];
  for (const ev of events) {
    const words = new Set(Q.flat(ev.text).trim().split(' '));
    for (const au of Object.keys(N)) {
      const rec = await src().commentary(L, au, ev.b, ev.c); if (!rec) continue;
      for (const part of segmentParts(rec, ev.v)) {
        const ss = sentences(pure(plainOf(part.html), L));
        // the place that explains this verse speaks of what the question asks ("wept", "Lazarus")
        if (!(Q.cover(ss.join(' '), a).cov >= 0.5)) continue;
        ss.forEach((s, i) => {
          // not the verse again, a heading, a question or a Father's name
          const w = Q.flat(s).trim().split(' ');
          if (w.length < 8 || w.filter(x => words.has(x)).length / w.length > 0.6 || (!/[.!?؟:;،,»”"]$/.test(s.trim()) && s.length < 90) || ASKS[L].test(L === 'ar' ? Q.norm(s) : s) || /[?؟]\s*["”»]?$/.test(s)) return;
          const r = rate(s, a, kind, 'comm', { implied: a.terms, bonus: 1.15 - Math.min(0.25, i * 0.02), meta: { author: au, book: ev.b, chapter: ev.c, ctx: ss, at: i, verse: ev.v } });
          if (r) out.push(r);
        });
      }
    }
  }
  return out.sort((x, y) => y.score - x.score);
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
// keep: which documents may be chosen at all (the rest count for nothing, as if they were not in the index).
async function indexHits(a, meta, getShard, limit, titles = false, keep = null) {
  if (!meta) return [];
  // a term's keys: every form of it (for a phrase, its rarest-looking word: the longest)
  const keysOf = (t) => [...new Set(t.alts.map(f => libKey(libNorm(f.replace(/^=/, '').split(' ').sort((x, y) => y.length - x.length)[0]))).filter(k => k.length >= 2))];
  const tk = a.terms.map(keysOf);
  const all = tk.flat().concat(titles ? tk.flat().map(k => '^' + k) : []);
  const need = [...new Set(all.map(k => shardOf(k, meta.shards)))];
  const shards = new Map(await Promise.all(need.map(async i => [i, (await getShard(i)) || {}])));
  const N = (keep ? meta.docs.filter(keep) : meta.docs).length || 1;
  const allowed = (d) => !keep || keep(meta.docs[d]);
  const score = new Map(), inTitle = new Map();
  tk.forEach((keys, ti) => {
    const docs = new Set(), tdocs = new Set();
    for (const k of keys) {
      for (const d of decode(shards.get(shardOf(k, meta.shards))[k])) if (allowed(d)) docs.add(d);
      if (titles) for (const d of decode(shards.get(shardOf('^' + k, meta.shards))['^' + k])) if (allowed(d)) tdocs.add(d);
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
  // "holy" said one way or another ("الثالوث القدوس" is the entry "الثالوث الأقدس"; "the Holy Trinity" is "Trinity")
  const HOLY = L === 'ar' ? / (القدوس|الاقدس|المقدس|المقدسه|القديس|القديسه)$/ : /^(holy|blessed|saint|st) /;
  if (HOLY.test(k)) { const bare = k.replace(HOLY, ''); tries.push(bare); if (L === 'ar') for (const h of ['الاقدس', 'القدوس', 'المقدس']) tries.push(bare + ' ' + h); }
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
  // The Helper answers from the church's own books. The free classics (ids "free-…") come from many Christian traditions:
  // they are there to read and search in the Library, never to be quoted as the answer in this Coptic Orthodox app.
  const hits = await indexHits(a, meta, (i) => src().libShard(L, i), 10, true, (doc) => !String(doc[0]).startsWith('free-'));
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
  if (r.from === 'comm') return `${(N[r.author] || {})[L] || r.author}${L === 'ar' ? '، ' : ', '}${r.chapter === 0 ? `${bookName(r.book, L)} (${T[L].intro})` : refText(r.book, r.chapter, r.verse || null, null, L)}`;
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
  if (!m) return unquotedVerse(a, list);
  const p = Q.flat(m[1]);
  if (p.trim().split(' ').length < 3) return null;
  const v = list.find(x => vflat(x).includes(p));
  return v ? { book: v.b, chapter: v.c, verse: v.v } : null;
}
// the same without quotation marks ("ما معنى أنا الكرمة الحقيقية؟", "explain I am the bread of life"): the words asked
// about, when they are a phrase of one or two verses only (common words such as "the Holy Spirit" are in many)
const ASK_LEAD = {
  ar: /^(?:(?:ما|ماذا|ايه) (?:معني|تعني|يعني|المقصود ب|المقصود من|يقصد ب)|معني|(?:اشرح|فسر|وضح)(?: لي| لنا)?(?: ايه| اية| الايه| قول(?: المسيح| الرب| يسوع)?)?|تفسير(?: ايه| الايه| قول(?: المسيح| الرب| يسوع)?)?|شرح(?: ايه| الايه)?) /,
  en: /^(?:what (?:does|do|did) |what is (?:meant by |the meaning of )|what is |explain (?:the verse |the words )?|the meaning of |meaning of |interpret )/,
};
const ASK_TAIL = { ar: / (?:يعني ايه|معناها ايه|معناه ايه|ماذا تعني|ماذا يعني)$/, en: / (?:mean|means|meant)$/ };
// A follow-up with nothing of its own ("فسر", "اشرح أكثر", "explain", "tell me more"): the verse the conversation was
// about, from the reader's earlier questions (newest first), or else the first verse the last answer cited.
const FOLLOW_UP = {
  ar: /^(?:(?:فسر|فسرها|فسره|اشرح|اشرحها|اشرحه|وضح|وضحها|وضحه|تفسير|التفسير|تفسيرها|تفسيره|شرح|الشرح|المزيد|زيدني|كمل|اكمل|يعني ايه|معناها ايه|ما معناها|ما معناه)(?: (?:اكثر|اكتر|لي|لنا|الايه|الايه دي|هذه الايه|ده|دي|هذا|هذه|بالتفصيل|من فضلك|لو سمحت))*)$/,
  en: /^(?:(?:explain|interpret|elaborate|clarify)(?: (?:it|this|that|the verse|this verse|that verse|more|further|in detail|please))*|(?:tell me )?more(?: please)?|go on|continue|what does (?:it|that|this) mean|meaning|the meaning)$/,
};
async function followUpVerse(question, history, lang) {
  const L = lang === 'en' ? 'en' : 'ar';
  const q = Q.norm(question).replace(/[؟?!.,،:;«»"“”]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!FOLLOW_UP[L].test(q) || !Array.isArray(history) || !history.length) return null;
  const past = history.filter(m => m && typeof m.content === 'string' && m.content.trim());
  for (const m of [...past].reverse()) {
    if (m.role !== 'user' || FOLLOW_UP.ar.test(Q.norm(m.content).trim()) || FOLLOW_UP.en.test(Q.norm(m.content).trim())) continue;
    const ml = /[؀-ۿ]/.test(m.content) ? 'ar' : 'en';
    const a = Q.read(m.content, { lang: ml });
    const tv = targetVerse({ question: m.content }, a.refs) || (await quotedVerse(a, await src().verses(ml)));
    if (tv) return tv;
  }
  const lastBot = [...past].reverse().find(m => m.role === 'assistant');
  const ref = lastBot && require('./refs').findRefs(lastBot.content).find(r => r.verse);
  return ref ? { book: ref.book, chapter: ref.chapter, verse: ref.verse } : null;
}
// the question a follow-up stands for: "explain John 15:1" / "فسر يوحنا 15: 1"
const followUpQuestion = (tv, lang) => (lang === 'en' ? 'explain ' : 'فسر ') + refText(tv.book, tv.chapter, tv.verse, null, lang === 'en' ? 'en' : 'ar');

function unquotedVerse(a, list) {
  const L = a.L === 'ar' ? 'ar' : 'en';
  const q = Q.norm(a.question).replace(/[؟?!.,،:;«»"“”]/g, ' ').replace(/\s+/g, ' ').trim();
  const rest = q.replace(ASK_LEAD[L], '').replace(ASK_TAIL[L], '').trim();
  if (rest === q || rest.split(' ').length < 3) return null;
  const p = Q.flat(rest);
  const hits = [];
  for (const x of list) { if (vflat(x).includes(p)) { hits.push(x); if (hits.length > 2) return null; } }
  return hits.length ? { book: hits[0].b, chapter: hits[0].c, verse: hits[0].v } : null;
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
    // in a section on several verses the explanation of this one follows the place that quotes it, when the pastor
    // quotes the verses again one by one ("B. The Son calls the weary …: The Lord calls all those who are weary saying,
    // “Come to me, all you who labor …”", Matthew 11:25-30); what comes before is about the verses before
    let from = -1;
    if (!whole && seg.verses[0] !== seg.verses[1]) {
      const vq = { ...a, terms: Q.termsOf(vt[L], L).map(t => ({ ...t, idf: 1 })) };
      if (vq.terms.length >= 3) ss.forEach((s, i) => { if (Q.cover(s, vq).cov >= 0.6 && keep.slice(i + 1).some(Boolean)) from = i; });
    }
    const after = from >= 0 ? scored.filter(x => x.i > from) : scored;
    // in the whole chapter the verse's own words must be there (and nothing counts for coming first)
    const at = whole ? 0 : 0.004;
    let pick = after.reduce((p, x) => (x.c - at * (x.i - from) > p.c - at * (p.i - from) ? x : p), after[0]);
    if (whole && !(pick.c >= 0.34)) continue;
    if (!(pick.c > 0)) pick = after[0];
    // with the sentences that follow it in the explanation
    let text = pick.s; let i = pick.i;
    // (past a short line between them: the name of the Father quoted next)
    while (text.length < (n ? 400 : 650)) { if (keep[i + 1]) text += ' ' + ss[++i]; else if (keep[i + 2] && ss[i + 1].length < 40) { i++; text += ' ' + ss[++i]; } else break; }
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

// A word the text itself gives as a name: "called Golgotha", "which is called Gabbatha", "in the Hebrew tongue Golgotha",
// "يدعى جمجمة", "يقال له بالعبرانية جلجثة", "المسمى …" (toks: flat words; p: the word's place)
// (past a word for "place": "يقال له موضع الجمجمة"; the word for "place" itself is not the name)
const CALLED = { en: /^(called|named|calleth|surnamed|hebrew|greek|tongue|interpreted)$/, ar: /^و?(يدعي|تدعي|يسمي|تسمي|المسمي|المسماه|المدعو|المدعوه|اسمه|اسمها|بالعبرانيه|بالعبريه|بالاراميه|باليونانيه)$/ };
const PLACE_WORD = { en: /^(place|city|mount|mountain|land|valley|town|field|garden)$/, ar: /^(ال)?(موضع|مكان|مدينه|قريه|جبل|ارض|بلده|وادي|حقل|بستان|بركه)$/ };
// (not "written in Hebrew and Greek": a language, and a word joined by "and", is not the name)
const TONGUE = /^(و|ب)?(ال)?(عبرانيه|عبريه|يونانيه|لاتينيه|اراميه|سريانيه|قبطيه)$|^(hebrew|greek|latin|aramaic|syriac|coptic)$/;
function calledAt(toks, p, L) {
  const cue = (q) => q >= 0 && (CALLED[L].test(toks[q]) || (L === 'ar' && toks[q] === 'له' && /^و?يقال$/.test(toks[q - 1] || '')));
  if (!toks[p] || CALLED[L].test(toks[p]) || PLACE_WORD[L].test(toks[p]) || TONGUE.test(toks[p]) || toks[p] === 'له' || (L === 'ar' && /^وال/.test(toks[p]))) return false;
  return cue(p - 1) || (PLACE_WORD[L].test(toks[p - 1] || '') && cue(p - 2));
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
    const k = two && arNames.has(two) ? two : arNames.has(w) ? w : arNames.has(bare(w)) ? bare(w) : calledAt(toks, i, 'ar') ? bare(w) : null;
    if (k && k.length >= 3 && !q.includes(' ' + k + ' ') && !asked.has(k) && !asked.has(w) && !out.includes(k)) out.push(k);
  });
  return out;
}
// A name standing as a place: after "in / at / from / to" ("في بيت لحم", "ببيت لحم"), after a word for a place ("mount
// Sinai", "جبل سيناء"), or the name the text gives a place ("a place called Golgotha", "الموضع الذي يدعى جمجمة").
// first: the name's first word, p: where it stands in toks.
function isPlace(toks, p, first, L) {
  if (p < 0) return false;
  if (PLACE_WORD[L].test(toks[p - 1] || '') && !PLACE_WORD[L].test(toks[p])) return true;
  return L === 'en' ? /^(in|at|from|to|into|unto|of|near)$/.test(toks[p - 1] || '') || calledAt(toks, p, 'en')
    : /^(في|الي|من|عند|قرب)$/.test(toks[p - 1] || '') || (/^(ب|في)/.test(toks[p] || '') && toks[p] !== first) || calledAt(toks, p, 'ar');
}
// A text without the references in it ("( Gen. 25:26; 27:36 )", "Luke 1:5", "(لو 1: 5)")
const refless = (s) => String(s).replace(/\([^()]*\d[^()]*\)/g, ' ').replace(/\b[1-3]?\s?[A-Z][a-z]+\.?\s+\d+\s*[:.]\s*\d+(?:\s*[-–,]\s*\d+)*/g, ' ').replace(/\d+\s*:\s*\d+(?:\s*[-–]\s*\d+)?/g, ' ');
// The names a text gives besides the question's, without the names it gives a place ("called Golgotha"): who else "he"
// may be
function othersIn(text, a) {
  const toks = Q.flat(String(text).replace(/\([^()]*\d[^()]*\)/g, ' ')).trim().split(' ');
  return namesIn(text, a).filter(k => {
    const f = k.split(' ')[0]; const p = toks.findIndex(w => w === f || w.replace(/^(و|ف|ب|ل|ال|وال|بال|لل)/, '') === f);
    return !(p >= 0 && (calledAt(toks, p, a.L) || PLACE_WORD[a.L].test(toks[p - 1] || '')));
  });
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
// The person or place the question is about ("Jacob" in "how many sons did Jacob have", "Jesus"), if it names one
function subjectOf(a) {
  if (a.subject !== undefined) return a.subject;
  return (a.subject = a.terms.find(t => t.alts.includes('jesus') || t.alts.includes('المسيح') || isName(t, a)) || null);
}
// a word of the question that is a name ("Jacob", "لعازر")
function isName(t, a) {
  if (a.L === 'ar') return !!(arNames && arNames.has(t.w));
  const m = a.question.match(new RegExp(`\\b${Q.esc(t.w)}`, 'i')); return !!m && /[A-Z]/.test(m[0][0]);
}
// little words that may stand between the thing counted and its number ("the sons of Jacob were twelve")
const GLUE = { en: /^(of|the|a|an|were|was|are|is|be|been|had|has|have|all|in|at|that|which|there|then)$/, ar: /^و?(من|كان|كانت|كانوا|هم|هي|هو|في|كل|جميع|عدد|عددهم|جمله)$/ };
// What a candidate answers with, for questions that ask for a number or a name: [{ key, w }]
function answerKeys(r, a) {
  const toks = Q.flat(r.text).trim().split(' ');
  if (a.wh === 'howmany' || a.wh === 'howold') {
    // the number next to the thing counted ("three days", "اربعين يوما") counts fully, any other number a little
    // ("one" is mostly "one of …": it counts little)
    // (and near the question's other words: "it rained forty days", not "for yet seven days, and I will cause it to rain")
    // (not the numbers of references: "( Gen. 25:26; 27:36 )")
    const text = refless(r.text); const toks = Q.flat(text).trim().split(' ');
    const cl = Q.clauses(text); const same = (p, q) => !cl || cl[p] === cl[q];
    const unit = a.unit ? Q.positions(toks, a.unit, a.L) : [];
    const other = a.terms.filter(t => t !== a.unit).flatMap(t => Q.positions(toks, t, a.L));
    // only the question's words and little words between the thing counted and its number, in one clause
    const glued = (i, j) => j - i <= 7 && toks.slice(i + 1, j).every((w, k) => GLUE[a.L].test(w) || other.includes(i + 1 + k));
    // the question's subject, when the sentence names it, in the number's clause ("when Jesus came, he found that he
    // had lain in the grave four days": the four days are Lazarus')
    const subj = subjectOf(a); const sp = subj && subj !== a.unit ? Q.positions(toks, subj, a.L) : [];
    return Q.numbersIn(toks, a.L).map(n => {
      const counted = !a.unit || unit.some(p => same(p, n.at) && ((p >= n.at - 3 && p <= n.end + 3) || (p < n.at ? glued(p, n.at) : glued(n.end, p))));
      // "two of the sons of Jacob", "واحد من الاثني عشر": a part, not how many there are
      const part = /^(of|من)$/.test(toks[n.end + 1] || '');
      const said = !sp.length || sp.some(p => same(p, n.at));
      return { key: String(n.value), w: (counted ? 1 : 0.12) * (n.value === 1 ? 0.3 : 1) * (part ? 0.3 : 1) * (said ? 1 : 0.4) * (!other.length || other.some(p => Math.abs(p - n.at) <= 6) ? 1 : 0.6) };
    });
  }
  if (a.wh === 'who' || a.wh === 'where') {
    // a name just before or after the question's own words ("Judas, which betrayed him", "Saul the first king of
    // Israel") counts fully; a name between them is part of them ("the first year of Asa king of Judah"): little
    // ("his" said of a name of the question stands where that name does: "Abraham buried Sarah his wife")
    const pos = a.terms.map(t => Q.positions(toks, t, a.L)); const own = Q.owned(toks, a, pos);
    const at = a.terms.flatMap((t, k) => (t.alts.includes('jesus') || t.alts.includes('المسيح') ? [] : pos[k].concat(own.extra[k]))).sort((x, y) => x - y);
    // in "the R of X" ("the wife of Moses", "Moses' brother") a name by X alone is X's in another way ("Jethro, Moses'
    // father in law"): it stands by the question's words when it stands by R; so a place by the subject of "where"
    // alone is where something else happened ("Moses comes to Egypt carrying the rod")
    const g = Q.genitives(a); const x = g.findIndex(Boolean);
    const X = x >= 0 ? (g[x] === 'of' ? x + 1 : x) : a.wh === 'where' && subjectOf(a) ? a.terms.indexOf(subjectOf(a)) : -1;
    const lone = X >= 0 && isName(a.terms[X], a) && (x < 0 || !isName(a.terms[g[x] === 'of' ? x : x + 1], a));
    const by = lone ? at.filter(p => !pos[X].concat(own.extra[X]).includes(p)) : at;
    const ks = namesIn(r.text, a).map(k => {
      const first = k.split(' ')[0];
      const p = toks.findIndex(w => w === first || w.replace(/^(و|ف|ب|ل|ال|وال|بال|لل)/, '') === first);
      if (a.wh === 'where' && !isPlace(toks, p, first, a.L)) return { key: k, w: 0.1 };
      // (two verses read together for the place the second one gives: it is the place of what the first one tells)
      if (r.joined) return { key: k, w: 1 };
      // (the name right by that run, though the name the run is said of stands before it: "Abraham buried Sarah his
      // wife", "Jethro, Moses' father in law, took Zipporah, Moses' wife", "صفورة امرأة موسى")
      if (r.chain && (p === r.chain[0] - 1 || p === r.chain[1] + 1)) return { key: k, w: 1.5 };
      const inside = at.some((x, i) => at.slice(i + 1).some(y => x < p && p < y && y - x <= 6));
      // right before or after the question's words in one run: the strongest
      if (r.chain && !inside && ((p < r.chain[0] && r.chain[0] - p <= 3) || (p > r.chain[1] && p - r.chain[1] <= 3))) return { key: k, w: 1.5 };
      return { key: k, w: inside ? 0.2 : by.some(x => Math.abs(x - p) <= 3) ? 1 : 0.3 };
    });
    // a dictionary entry on a person or place answers with its own name ("Saul", "Elisabeth": "he betrayed our Lord"
    // in the entry on Judas); when the sentence names it, where it stands says whether it answers ("… settled in North
    // Africa …, and the man who carried the cross of Christ …" in the entry on Africa does not say where He was crucified)
    if (r.from === 'dict' && r.title) {
      const t = Q.flat(r.title.split('|')[0]).trim().split(' ')[0];
      if (t && !Q.flat(a.question).includes(' ' + t + ' ') && (a.L === 'ar' ? arNames && arNames.has(t) : !enNames || enNames.has(t)) && !ks.some(x => x.key === t)) ks.unshift({ key: t, w: 1 });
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
  // (not a number inside a reference: "( Gen. 35:22 )")
  let depth = 0;
  const inRef = idx.map(i => { const w = words[i], o = (w.match(/\(/g) || []).length; const d = depth + o; depth = Math.max(0, d - (w.match(/\)/g) || []).length); return d > 0 || /\d\s*:\s*\d/.test(w); });
  if (/^\d+$/.test(key)) { const n = Q.numbersIn(toks, a.L).find(x => String(x.value) === key && !inRef[x.at]); if (n) { from = n.at; to = n.end; } }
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
  // the question's rarest word carries its point ("tomb" in "how many days was Jesus in the tomb?"): a sentence without
  // it answers another question ("after six days Jesus taketh Peter"), and counts for less
  const rare = a.terms.length >= 2 ? a.terms.reduce((m, t, i) => ((t.idf || 0) > (a.terms[m].idf || 0) ? i : m), 0) : -1;
  // a number answers when it is said of what the question asks happened ("in the tomb", "it rained"), not only of its
  // subject and the thing counted ("after six days Jesus taketh Peter")
  const count = a.wh === 'howmany' || a.wh === 'howold';
  const event = count ? a.terms.map((t, i) => i).filter(i => a.terms[i] !== a.unit && a.terms[i] !== subjectOf(a)) : [];
  const off = (r) => (count ? event.length && r.found && !event.some(i => r.found[i]) : rare >= 0 && r.found && !r.found[rare]);
  const said = new Set(); // the same words quoted again (a verse quoted in an explanation) vote once
  // the 30 best sentences that give a number or a name (one that gives none has no vote, and takes no place)
  let voters = 0;
  for (const r of all.filter(r => r.cov >= 0.55).slice(0, 90)) {
    if (voters >= 30) break;
    const sig = Q.flat(r.text).replace(/\d+/g, '').replace(/\s+/g, ' ').trim().slice(0, 50);
    if (said.has(sig)) { r.keys = []; continue; }
    said.add(sig);
    const best = new Map();
    for (const { key, w } of answerKeys(r, a)) best.set(key, Math.max(best.get(key) || 0, w));
    r.keys = [...best.keys()]; r.kw = best;
    if (r.keys.length) voters++;
    // a sentence that has the question's words in the question's order ("the first king of Israel") is better
    // evidence; so is the verse that gives a whole life ("all the days of Methuselah were …")
    const weight = r.score * (r.chain ? 2 : 0.3 + 0.7 * r.near / pairs) * (r.lifespan ? 2.5 : 1) * (off(r) ? (count ? 0.2 : 0.5) : 1);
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
  const ev = await eventCandidates(a, kind, list).catch(() => []);
  // (equal scores: the shorter sentence, it says it more plainly)
  const order = (x, y) => y.score - x.score || x.text.length - y.text.length;
  let all = [...bible, ...comm, ...ev, ...dic, ...lib].sort(order);
  // what most of them agree on (a number, a name) puts forward the sentences that give it
  const voted = vote(all, a);
  if (voted) all = all.map(r => (r.keys && r.keys.includes(voted) ? { ...r, score: r.score * 1.4, agreed: true } : r)).sort(order);
  // the best passages, for an AI engine to read (lib/ai.js)
  if (opts.collect) for (const r of all.filter((r, i) => all.findIndex(x => sameSource(x, r)) === i).slice(0, 10)) opts.collect.push({ cite: cite(r, L), text: r.from === 'bible' ? r.text : withNext(r), from: r.from });
  if (opts.trace) opts.trace.push(...all.slice(0, opts.trace.n || 12).map(r => ({ from: r.from, score: +r.score.toFixed(3), cov: +r.cov.toFixed(2), near: r.near, keys: r.keys, kw: r.kw && Object.fromEntries(r.kw), text: r.text.slice(0, 140) })), { voted });
  // the lead gives the agreed number or name, unless only a much weaker sentence gives it; among those, one that
  // names the question's subject ("Jesus" in "how many days was Jesus in the tomb") rather than only its other words
  const subject = subjectOf(a);
  const named = (r) => (subject && Q.holds(Q.flat(r.text), subject, a.L) ? 1.5 : 1);
  // (and one that says it of the thing asked: "the sons of Jacob were twelve", not "twelve stones, according to … the sons
  // of Jacob"; a number it gives first: not "for yet seven days, and I will cause it to rain … forty days"; a name in the
  // dictionary's entry on that very person: "Elisabeth: … the mother of John the Baptist", not "His father, Zacharias, …
  // and his mother, Elisabeth" in the entry on John)
  const first = (r) => (r.keys || []).find(k => r.kw.get(k) >= 0.25);
  const own = (r) => r.from === 'dict' && r.title && Q.flat(r.title.split('|')[0]).trim().split(' ')[0] === voted;
  const says = (r) => (0.5 + Math.min(1, (r.kw && r.kw.get(voted)) || 0)) * (/^\d+$/.test(voted || '') && r.kw && first(r) !== voted ? 0.75 : 1) * (own(r) ? 1.3 : 1);
  const agreed = voted && all.filter(r => r.agreed && r.score >= all[0].score * 0.5).sort((x, y) => y.score * named(y) * says(y) - x.score * named(x) * says(x))[0];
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
  // which words of a text are names (whose "his" is: lib/question.js owned)
  a.nameTok = (w) => (a.L === 'en' ? !!enNames && enNames.has(w) : !!arNames && (arNames.has(w) || arNames.has(w.replace(/^(و|ف|ب|ل|ال|وال|بال|لل)(?=...)/, ''))));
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

module.exports = { answer, evidence, source: () => src(), setSource, targetVerse, followUpVerse, followUpQuestion, plainOf, sentences, pure, entityAsked, isChapterQuestion, facetsOf, entryNamed };
