// Questions written by the app itself from a Bible passage, with no AI: complete the verse (a word hidden, four to
// choose from), which verse says it, which of these lines is from the passage, which comes first, and how many verses
// the chapter has. Every question is answered by the passage's own words, so nothing is made up. A seed gives other
// questions from the same passage. Each question is in the language of the passage alone.
import type { Lang } from './types';

export interface BankVerse { n: number; text: string }
export interface BankQuestion {
  q: string;
  options: string[];
  answer: number;
  verse?: number;
  why?: string;
  kind: 'blank' | 'which' | 'inPassage' | 'order' | 'count';
}
export interface BankInput {
  lang: Lang;
  /** "يوحنا 3" / "John 3" */
  ref: string;
  verses: BankVerse[];
  /** verses of another chapter of the same book, for the questions that ask what is not in the passage */
  others?: BankVerse[];
  /** how many verses the whole chapter has (for the count question) */
  chapterVerses?: number;
  seed?: number;
  count?: number;
}

const T = {
  ar: {
    blank: 'أكمل الآية:', which: 'في أي آية من {ref} جاء هذا الكلام؟', verse: 'الآية {n}', inPassage: 'أي هذه الكلمات من {ref}؟', order: 'أي هذه الكلمات جاء أولًا في {ref}؟',
    count: 'كم عدد آيات {ref}؟', verses: '{n} آية', whyVerse: '{ref}: {n} — {text}',
  },
  en: {
    blank: 'Complete the verse:', which: 'In which verse of {ref} are these words?', verse: 'Verse {n}', inPassage: 'Which of these lines is from {ref}?', order: 'Which of these comes first in {ref}?',
    count: 'How many verses does {ref} have?', verses: '{n} verses', whyVerse: '{ref}:{n} — {text}',
  },
};
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));

const STOP_AR = new Set('في من على الى إلى عن أن إن ان كان هو هي هم الذي التي الذين لا ما قد ثم كل هذا هذه ذلك له لها لهم به بها مع حتى لكن أو او أي اي إذ إذا اذا قال فقال لأن لان أيضا ايضا كما عند بين أمام امام ليس بل نحو يا أنا انا أنت انت نحن أنتم انتم هؤلاء وكان فكان ولما لما كانوا هناك هنا ولا وما وهو وهي وهم وقال وإذ ولكن إنه انه إني اني إنما انما حينئذ لكي كي لئلا منه منها منهم لك لكم إليه اليه عليه عليها عليهم فيه فيها فيهم إليهم اليهم بل أما اما ذاك تلك هوذا أيها ايها شيء شيئا كلهم كله بعد قبل فوق تحت'.split(/\s+/));
const STOP_EN = new Set('the and of to that in he shall unto for his a they be is him not them it with all thou thy was which my me but ye their have will from as are this when by you were upon there then said had out one her she what so if no do your hath also into us we who i an at or been these up thee on am go came them saith say let now how may because any whom shall should even hast art than thine him'.split(/\s+/));

const normAr = (w: string) => w.replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/^(و|ف)?(ب|ل|ك)?(ال)?/, '').replace(/ة$/, 'ه').replace(/ى$/, 'ي');
const normEn = (w: string) => w.toLowerCase().replace(/[^a-z]/g, '');
const strip = (w: string) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/** A small deterministic random source, so a seed gives the same questions again. */
function rng(seed: number) {
  let s = (seed * 2654435761 + 1013904223) >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const shuffle = <X,>(arr: X[], r: () => number): X[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const pick = <X,>(arr: X[], r: () => number): X => arr[Math.floor(r() * arr.length)];

/** The words of a verse worth asking about: not stop words, not numbers, long enough to be a real word. */
function contentWords(text: string, lang: Lang): { i: number; w: string; key: string }[] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: { i: number; w: string; key: string }[] = [];
  words.forEach((raw, i) => {
    const w = strip(raw);
    if (!w || /\d/.test(w)) return;
    const key = lang === 'ar' ? normAr(w) : normEn(w);
    const stop = lang === 'ar' ? STOP_AR.has(w) || STOP_AR.has(normAr(w)) || STOP_AR.has(w.replace(/^و/, '')) : STOP_EN.has(key);
    if (stop || key.length < (lang === 'ar' ? 3 : 4)) return;
    out.push({ i, w, key });
  });
  return out;
}

/** The first few words of a verse, as a short quotation. */
function excerpt(text: string, maxWords = 9): string {
  const words = text.split(/\s+/).filter(Boolean);
  return words.length <= maxWords ? text.trim() : words.slice(0, maxWords).join(' ') + '…';
}

export function makeQuestions(input: BankInput): BankQuestion[] {
  const { lang, ref } = input;
  const t = T[lang];
  const r = rng((input.seed || 0) + 7);
  const want = Math.max(1, Math.min(30, input.count || 10));
  const verses = input.verses.filter((v) => v.text && v.text.trim());
  if (!verses.length) return [];
  const out: BankQuestion[] = [];
  // each kind asks about different verses, but the kinds may share a verse
  const used: Record<string, Set<number>> = {};
  const freshVerse = (kind: string, ok: (v: BankVerse) => boolean) => {
    const seen = (used[kind] = used[kind] || new Set<number>());
    const pool = verses.filter((v) => !seen.has(v.n) && ok(v));
    const v = pool.length ? pick(pool, r) : null;
    if (v) seen.add(v.n);
    return v;
  };
  const why = (v: BankVerse) => fill(t.whyVerse, { ref, n: v.n, text: v.text });

  // 1. complete the verse: the backbone of the bank (about half the questions)
  const blanks = Math.ceil(want * 0.5);
  for (let k = 0; k < blanks * 3 && out.filter((x) => x.kind === 'blank').length < blanks; k++) {
    const v = freshVerse('blank', (x) => x.text.split(/\s+/).length >= 6 && contentWords(x.text, lang).length >= 2);
    if (!v) break;
    const words = v.text.split(/\s+/).filter(Boolean);
    const cands = contentWords(v.text, lang).sort((a, b) => b.w.length - a.w.length).slice(0, 4);
    const target = pick(cands, r);
    // distractors: real words of the same passage, of a similar length, not the same word
    const pool = new Map<string, string>();
    for (const o of verses) if (o.n !== v.n) for (const cw of contentWords(o.text, lang)) if (cw.key !== target.key && Math.abs(cw.w.length - target.w.length) <= 3) pool.set(cw.key, cw.w);
    const distractors = shuffle([...pool.values()], r).slice(0, 3);
    if (distractors.length < 3) continue;
    const options = shuffle([target.w, ...distractors], r);
    const shown = words.map((w, i) => (i === target.i ? '______' : w)).join(' ');
    out.push({ kind: 'blank', q: `${t.blank}\n${shown}`, options, answer: options.indexOf(target.w), verse: v.n, why: why(v) });
  }

  // 2. which verse says it (when the passage has at least four verses)
  if (verses.length >= 4) {
    const n = Math.ceil(want * 0.2);
    for (let k = 0; k < n * 2 && out.filter((x) => x.kind === 'which').length < n; k++) {
      const v = freshVerse('which', (x) => x.text.split(/\s+/).length >= 5);
      if (!v) break;
      const others = shuffle(verses.filter((x) => x.n !== v.n).map((x) => x.n), r).slice(0, 3);
      const nums = shuffle([v.n, ...others], r);
      out.push({ kind: 'which', q: `${fill(t.which, { ref })}\n«${excerpt(v.text)}»`, options: nums.map((x) => fill(t.verse, { n: x })), answer: nums.indexOf(v.n), verse: v.n, why: why(v) });
    }
  }

  // 3. which of these lines is from the passage (needs another chapter's verses)
  const others = (input.others || []).filter((x) => x.text && x.text.split(/\s+/).length >= 5);
  if (others.length >= 3) {
    const n = Math.ceil(want * 0.15);
    for (let k = 0; k < n * 2 && out.filter((x) => x.kind === 'inPassage').length < n; k++) {
      const v = freshVerse('inPassage', (x) => x.text.split(/\s+/).length >= 5);
      if (!v) break;
      const wrong = shuffle(others, r).slice(0, 3).map((x) => excerpt(x.text));
      const options = shuffle([excerpt(v.text), ...wrong], r);
      out.push({ kind: 'inPassage', q: fill(t.inPassage, { ref }), options, answer: options.indexOf(excerpt(v.text)), verse: v.n, why: why(v) });
    }
  }

  // 4. which comes first
  if (verses.length >= 4) {
    const n = Math.ceil(want * 0.1);
    for (let k = 0; k < n * 2 && out.filter((x) => x.kind === 'order').length < n; k++) {
      const four = shuffle(verses.filter((x) => x.text.split(/\s+/).length >= 4), r).slice(0, 4);
      if (four.length < 4) break;
      const first = four.reduce((a, b) => (a.n < b.n ? a : b));
      const options = four.map((x) => excerpt(x.text, 7));
      out.push({ kind: 'order', q: fill(t.order, { ref }), options, answer: four.indexOf(first), verse: first.n, why: why(first) });
    }
  }

  // 5. how many verses (one question, when the chapter is given)
  if (input.chapterVerses && input.chapterVerses >= 4) {
    const n = input.chapterVerses;
    const set = new Set<number>([n]);
    const steps = shuffle([-3, -2, -1, 1, 2, 3, 4, 5], r);
    for (const s of steps) if (set.size < 4 && n + s > 0) set.add(n + s);
    const options = shuffle([...set], r);
    out.push({ kind: 'count', q: fill(t.count, { ref }), options: options.map((x) => fill(t.verses, { n: x })), answer: options.indexOf(n) });
  }

  // every kind gets its turn, so a short list still has some of each; then mixed up
  const byKind = new Map<string, BankQuestion[]>();
  for (const q of shuffle(out, r)) byKind.set(q.kind, [...(byKind.get(q.kind) || []), q]);
  const chosen: BankQuestion[] = [];
  const order = ['blank', 'which', 'inPassage', 'order', 'count', 'blank', 'blank'];
  while (chosen.length < want && [...byKind.values()].some((l) => l.length)) {
    for (const k of order) {
      const l = byKind.get(k);
      if (l && l.length && chosen.length < want) chosen.push(l.shift() as BankQuestion);
    }
  }
  return shuffle(chosen, r);
}
