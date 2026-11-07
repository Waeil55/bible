// What can be read on the parchment, finding a book or reference from what is typed, and every book being in a group.
import { allChapters, BOOK_GROUPS, cleanName, findBooks, parseReference } from '@/lib/chapters';
import { onParchment, PARCHMENT, THEMES } from '@/lib/theme';
import type { Book } from '@/lib/types';

const light = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const book = (id: string, en: string, ar: string, chapters: number, testament: Book['testament'] = 'OT'): Book => ({ id, en, ar, chapters, testament });
const BOOKS = [
  book('Gen', 'Genesis', 'التكوين', 50),
  book('Ps', 'Psalms', 'المزامير', 151),
  book('John', 'John', 'يوحنا', 21, 'NT'),
  book('1John', '1 John', 'رسالة يوحنا الأولى', 5, 'NT'),
  book('Rev', 'Revelation', 'رؤيا يوحنا', 22, 'NT'),
];

describe('the parchment', () => {
  it('keeps everything on it readable', () => {
    const c = onParchment(THEMES.classic);
    for (const colour of [c.text, c.tint, c.muted, c.verseNum]) expect(contrast(colour, PARCHMENT.middle)).toBeGreaterThanOrEqual(4.5);
    for (const colour of [c.text, c.tint, c.muted]) expect(contrast(colour, PARCHMENT.edge)).toBeGreaterThanOrEqual(3);
  });
});

describe('going to a place in the Bible', () => {
  it('reads a reference however it is typed', () => {
    expect(parseReference('يوحنا 3:16', BOOKS)).toMatchObject({ book: { id: 'John' }, chapter: 3, verse: 16 });
    expect(parseReference('john 3 16', BOOKS)).toMatchObject({ book: { id: 'John' }, chapter: 3, verse: 16 });
    expect(parseReference('Gen 1', BOOKS)).toMatchObject({ book: { id: 'Gen' }, chapter: 1, verse: null });
    expect(parseReference('يوحنا ٣:١٦', BOOKS)).toMatchObject({ chapter: 3, verse: 16 });
    expect(parseReference('مز 23', BOOKS)).toMatchObject({ book: { id: 'Ps' }, chapter: 23 });
    expect(parseReference('مزمور 23', BOOKS)).toMatchObject({ book: { id: 'Ps' }, chapter: 23 });
    expect(parseReference('1 john 2', BOOKS)).toMatchObject({ book: { id: '1John' }, chapter: 2 });
  });

  it('does not make up a chapter that does not exist', () => {
    expect(parseReference('Gen 51', BOOKS)).toBeNull();
    expect(parseReference('Gen 0', BOOKS)).toBeNull();
    expect(parseReference('2 3', BOOKS)).toBeNull();
    expect(parseReference('john', BOOKS)).toBeNull();
    expect(parseReference('', BOOKS)).toBeNull();
    expect(parseReference('محبة 3', BOOKS)).toBeNull();
  });

  it('finds a book by the start of its name first', () => {
    expect(findBooks('يوح', BOOKS).map((b) => b.id)).toEqual(['John', '1John', 'Rev']);
    expect(findBooks('تكوين', BOOKS).map((b) => b.id)).toEqual(['Gen']);
    expect(findBooks('  ', BOOKS)).toEqual([]);
  });

  it('treats the forms of a letter as one', () => {
    expect(cleanName('الأُولى')).toBe('الاولي');
    expect(cleanName('رسالة')).toBe('رساله');
  });

  it('lays out every chapter in order', () => {
    const all = allChapters(BOOKS);
    expect(all).toHaveLength(50 + 151 + 21 + 5 + 22);
    expect(all[0]).toEqual({ book: 'Gen', chapter: 1 });
    expect(all[50]).toEqual({ book: 'Ps', chapter: 1 });
  });

  it('has no book in two groups', () => {
    const ids = BOOK_GROUPS.flatMap((g) => g.ids);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(73);
  });
});
