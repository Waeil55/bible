// How the app reads the study data: numbered words and references.
import { eraSpan, parseRef, piecesOf, refLabel, refText, timelineIn, wordId, yearLabel } from '../lib/study';

jest.mock('../engine', () => ({
  bookById: (id: string) => (id === 'Ps' ? { id, ar: 'المزامير', en: 'Psalms' } : id === 'Gen' ? { id, ar: 'التكوين', en: 'Genesis' } : undefined),
  loadChapter: async (book: string, c: number) => (book === 'Gen' && c === 1
    ? { verses: [{ n: 1, ar: 'في البدء', en: 'In the beginning' }, { n: 2, ar: 'وكانت الأرض', en: 'And the earth' }, { n: 3, ar: 'وقال الله', en: 'And God said' }] }
    : null),
}));
jest.mock('../lib/api', () => ({ enc: encodeURIComponent, getJSON: jest.fn() }));

describe('numbered words', () => {
  it('keeps every word, in order, with its number', () => {
    const verse = 'In the {beginning|7225} {God|430}, the {earth|776}.';
    const pieces = piecesOf(verse);
    expect(pieces.map((p) => p.text).join('')).toBe('In the beginning God, the earth.');
    expect(pieces.filter((p) => p.n != null).map((p) => p.n)).toEqual([7225, 430, 776]);
  });
  it('leaves a verse with no numbers whole', () => {
    expect(piecesOf('Selah.')).toEqual([{ text: 'Selah.' }]);
  });
  it('reads a word number however it is typed', () => {
    expect(wordId('G26')).toEqual({ kind: 'G', n: 26 });
    expect(wordId('h0430')).toEqual({ kind: 'H', n: 430 });
    expect(wordId('430')).toEqual({ kind: 'H', n: 430 });
    expect(wordId('love')).toBeNull();
    expect(wordId('G0')).toBeNull();
  });
});

describe('references', () => {
  it('understands a verse, a range and a range into the next chapter', () => {
    expect(parseRef('Ps.33.6')).toEqual({ book: 'Ps', chapter: 33, verse: 6, endChapter: 33, endVerse: 6 });
    expect(parseRef('Ps.34.1-8')).toEqual({ book: 'Ps', chapter: 34, verse: 1, endChapter: 34, endVerse: 8 });
    expect(parseRef('Gen.1.1-2.3')).toEqual({ book: 'Gen', chapter: 1, verse: 1, endChapter: 2, endVerse: 3 });
    expect(parseRef('nonsense')).toBeNull();
  });
  it('names them in the language asked for', () => {
    expect(refLabel('Ps.34.1-8', 'en')).toBe('Psalms 34:1-8');
    expect(refLabel('Ps.33.6', 'ar')).toBe('المزامير 33:6');
    expect(refLabel('Ps.34.1-8', 'ar')).toBe('المزامير \u206634:1-8\u2069');
    expect(refLabel('Gen.1.1-2.3', 'en')).toBe('Genesis 1:1-2:3');
  });
  it('gives the words of a range, in the language being read', async () => {
    expect(await refText('Gen.1.1-2', false)).toBe('In the beginning And the earth');
    expect(await refText('Gen.1.3', true)).toBe('وقال الله');
    expect(await refText('Gen.1.2-2.1', false)).toBe('And the earth And God said …');
    expect(await refText('Gen.9.1', false)).toBe('');
  });
});

describe('the timeline', () => {
  it('says every date as people say it', () => {
    expect(yearLabel({ y: -1446 }, 'en')).toBe('about 1446 BC');
    expect(yearLabel({ y: -6, y2: -4 }, 'en')).toBe('about 6–4 BC');
    expect(yearLabel({ y: 70, exact: true }, 'en')).toBe('AD 70');
    expect(yearLabel({ y: 47, y2: 48 }, 'en')).toBe('about AD 47–48');
    expect(yearLabel({ y: 30 }, 'ar')).toBe('نحو 30 م');
    expect(yearLabel({ y: -722, exact: true }, 'ar')).toBe('سنة 722 ق.م');
    expect(yearLabel({}, 'en')).toBe('');
  });
  const eras = [
    { id: 'a', en: 'A', ar: 'أ', events: [{ en: 'x', ar: 'س', enNote: '', arNote: '', refs: ['Gen.1.1'] }] },
    { id: 'b', en: 'B', ar: 'ب', events: [
      { y: -6, y2: -4, en: 'y', ar: 'ص', enNote: '', arNote: '', refs: ['Luke.2.7'] },
      { en: 'z', ar: 'ع', enNote: '', arNote: '', refs: ['Gen.22.2', 'Luke.2.46'] },
      { y: 30, en: 'w', ar: 'و', enNote: '', arNote: '', refs: [] },
    ] },
  ];
  it('names the dates of an era, across the birth of Christ too', () => {
    expect(eraSpan(eras[0], 'en')).toBe('');
    expect(eraSpan(eras[1], 'en')).toBe('about 6 BC – AD 30');
    expect(eraSpan(eras[1], 'ar')).toBe('نحو 6 ق.م – 30 م');
  });
  it('finds the events of a chapter', () => {
    expect(timelineIn(eras, 'Luke', 2)).toEqual([[1, 0], [1, 1]]);
    expect(timelineIn(eras, 'Gen', 22)).toEqual([[1, 1]]);
    expect(timelineIn(eras, 'Gen', 2)).toEqual([]);
  });
});
