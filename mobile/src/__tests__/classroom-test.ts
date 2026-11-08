// The classroom's pure pieces: the questions the app writes from a passage without AI, and spaced repetition.
import { makeQuestions, type BankVerse } from '@/lib/questionBank';
import { dueCards, fresh, review, summary } from '@/lib/spaced';

const john3en: BankVerse[] = [
  { n: 1, text: 'There was a man of the Pharisees, named Nicodemus, a ruler of the Jews:' },
  { n: 2, text: 'The same came to Jesus by night, and said unto him, Rabbi, we know that thou art a teacher come from God: for no man can do these miracles that thou doest, except God be with him.' },
  { n: 3, text: 'Jesus answered and said unto him, Verily, verily, I say unto thee, Except a man be born again, he cannot see the kingdom of God.' },
  { n: 4, text: 'Nicodemus saith unto him, How can a man be born when he is old? can he enter the second time into his mother\'s womb, and be born?' },
  { n: 5, text: 'Jesus answered, Verily, verily, I say unto thee, Except a man be born of water and of the Spirit, he cannot enter into the kingdom of God.' },
  { n: 6, text: 'That which is born of the flesh is flesh; and that which is born of the Spirit is spirit.' },
  { n: 7, text: 'Marvel not that I said unto thee, Ye must be born again.' },
  { n: 8, text: 'The wind bloweth where it listeth, and thou hearest the sound thereof, but canst not tell whence it cometh, and whither it goeth: so is every one that is born of the Spirit.' },
  { n: 16, text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' },
];
const john3ar: BankVerse[] = [
  { n: 1, text: 'كان إنسان من الفريسيين اسمه نيقوديموس رئيس لليهود.' },
  { n: 2, text: 'هذا جاء إلى يسوع ليلا وقال له: يا معلم، نعلم أنك قد أتيت من الله معلما، لأن ليس أحد يقدر أن يعمل هذه الآيات التي أنت تعمل إن لم يكن الله معه.' },
  { n: 3, text: 'أجاب يسوع وقال له: الحق الحق أقول لك: إن كان أحد لا يولد من فوق لا يقدر أن يرى ملكوت الله.' },
  { n: 5, text: 'أجاب يسوع: الحق الحق أقول لك: إن كان أحد لا يولد من الماء والروح لا يقدر أن يدخل ملكوت الله.' },
  { n: 6, text: 'المولود من الجسد جسد هو، والمولود من الروح هو روح.' },
  { n: 16, text: 'لأنه هكذا أحب الله العالم حتى بذل ابنه الوحيد، لكي لا يهلك كل من يؤمن به، بل تكون له الحياة الأبدية.' },
];
const john4: BankVerse[] = [
  { n: 7, text: 'There cometh a woman of Samaria to draw water: Jesus saith unto her, Give me to drink.' },
  { n: 10, text: 'Jesus answered and said unto her, If thou knewest the gift of God, and who it is that saith to thee, Give me to drink; thou wouldest have asked of him, and he would have given thee living water.' },
  { n: 14, text: 'But whosoever drinketh of the water that I shall give him shall never thirst; but the water that I shall give him shall be in him a well of water springing up into everlasting life.' },
  { n: 24, text: 'God is a Spirit: and they that worship him must worship him in spirit and in truth.' },
];

describe('the built-in question bank', () => {
  test('writes questions of every kind from the passage, each with four options and the right one among them', () => {
    const qs = makeQuestions({ lang: 'en', ref: 'John 3', verses: john3en, others: john4, chapterVerses: 36, count: 12 });
    expect(qs.length).toBeGreaterThanOrEqual(8);
    const kinds = new Set(qs.map((q) => q.kind));
    expect([...kinds].sort()).toEqual(['blank', 'count', 'inPassage', 'order', 'which']);
    for (const q of qs) {
      expect(q.options.length).toBe(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(4);
      expect(q.q.trim().length).toBeGreaterThan(5);
    }
    // a blank hides a real word of the verse, and its right option is that word
    const blank = qs.find((q) => q.kind === 'blank')!;
    expect(blank.q).toContain('______');
    const v = john3en.find((x) => x.n === blank.verse)!;
    expect(v.text).toContain(blank.options[blank.answer]);
    expect(blank.why).toContain(`John 3:${blank.verse}`);
    // the count question knows the chapter
    const count = qs.find((q) => q.kind === 'count')!;
    expect(count.options[count.answer]).toBe('36 verses');
    // a passage question's right line is from the passage, the others are not
    const inP = qs.find((q) => q.kind === 'inPassage')!;
    const right = inP.options[inP.answer].replace('…', '');
    expect(john3en.some((x) => x.text.startsWith(right))).toBe(true);
    inP.options.filter((_, i) => i !== inP.answer).forEach((o) => expect(john3en.some((x) => x.text.startsWith(o.replace('…', '')))).toBe(false));
  });
  test('Arabic questions are in Arabic only, with Arabic prompts', () => {
    const qs = makeQuestions({ lang: 'ar', ref: 'يوحنا 3', verses: john3ar, count: 8 });
    expect(qs.length).toBeGreaterThanOrEqual(4);
    for (const q of qs) {
      expect(/[a-zA-Z]/.test(q.q + q.options.join(''))).toBe(false);
    }
    const blank = qs.find((q) => q.kind === 'blank')!;
    expect(blank).toBeTruthy();
    // stop words are never the hidden word
    expect(['في', 'من', 'الله', 'إلى'].includes(blank.options[blank.answer])).toBe(false);
  });
  test('the same seed gives the same questions; another seed gives others', () => {
    const a = makeQuestions({ lang: 'en', ref: 'John 3', verses: john3en, seed: 1, count: 6 });
    const b = makeQuestions({ lang: 'en', ref: 'John 3', verses: john3en, seed: 1, count: 6 });
    const c = makeQuestions({ lang: 'en', ref: 'John 3', verses: john3en, seed: 2, count: 6 });
    expect(a).toEqual(b);
    expect(a.map((q) => q.q)).not.toEqual(c.map((q) => q.q));
  });
  test('a very short passage still gives what it can, and an empty one nothing', () => {
    expect(makeQuestions({ lang: 'en', ref: 'x', verses: [] })).toEqual([]);
    const qs = makeQuestions({ lang: 'en', ref: 'John 3', verses: john3en.slice(0, 2), count: 5 });
    expect(qs.every((q) => q.options.length === 4)).toBe(true);
  });
});

describe('spaced repetition', () => {
  const day = 86_400_000;
  test('a card known comes back in 1, then 3, then more days; a card missed comes back in minutes', () => {
    const now = Date.parse('2026-11-08T10:00:00Z');
    let s = review(fresh(now), 'good', now);
    expect(s.interval).toBe(1);
    expect(s.due).toBe(now + day);
    s = review(s, 'good', now + day);
    expect(s.interval).toBe(3);
    s = review(s, 'good', now + 4 * day);
    expect(s.interval).toBeGreaterThanOrEqual(7);
    const missed = review(s, 'again', now + 10 * day);
    expect(missed.reps).toBe(0);
    expect(missed.due - (now + 10 * day)).toBe(10 * 60_000);
    expect(missed.ease).toBeLessThan(s.ease);
    expect(missed.ease).toBeGreaterThanOrEqual(1.3);
  });
  test('due cards come first, most overdue first, then new ones; the summary counts each kind', () => {
    const now = 1_000_000_000_000;
    const cards = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
    const states = {
      a: { ...fresh(now), due: now - 2 * day, interval: 1 },
      b: { ...fresh(now), due: now - day, interval: 1 },
      c: { ...fresh(now), due: now + 30 * day, interval: 40 },
    };
    expect(dueCards(cards, states, now).map((c) => c.id)).toEqual(['a', 'b', 'd']);
    expect(dueCards(cards, states, now, 2).map((c) => c.id)).toEqual(['a', 'b']);
    expect(summary(cards, states, now)).toEqual({ fresh: 1, due: 2, learning: 0, known: 1, total: 4 });
  });
});
