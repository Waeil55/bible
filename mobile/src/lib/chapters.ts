// Every chapter of the Bible in order (the reader's pages), the books in their groups, and finding a book or a
// reference from what the reader types ("يوحنا 3:16", "john 3 16", "مز 23").
import type { StringKey } from './i18n';
import type { Book, Testament } from './types';

export interface ChapterPlace {
  book: string;
  chapter: number;
}

export const allChapters = (books: Book[]): ChapterPlace[] =>
  books.flatMap((b) => Array.from({ length: b.chapters }, (_, i) => ({ book: b.id, chapter: i + 1 })));

export const BOOK_GROUPS: { title: StringKey; testament: Testament; ids: string[] }[] = [
  { title: 'grLaw', testament: 'OT', ids: ['Gen', 'Exod', 'Lev', 'Num', 'Deut'] },
  { title: 'grHistory', testament: 'OT', ids: ['Josh', 'Judg', 'Ruth', '1Sam', '2Sam', '1Kgs', '2Kgs', '1Chr', '2Chr', 'Ezra', 'Neh', 'Esth'] },
  { title: 'grWisdom', testament: 'OT', ids: ['Job', 'Ps', 'Prov', 'Eccl', 'Song'] },
  { title: 'grProphets', testament: 'OT', ids: ['Isa', 'Jer', 'Lam', 'Ezek', 'Dan', 'Hos', 'Joel', 'Amos', 'Obad', 'Jonah', 'Mic', 'Nah', 'Hab', 'Zeph', 'Hag', 'Zech', 'Mal'] },
  { title: 'grDeutero', testament: 'DC', ids: ['Tob', 'Jdt', 'Wis', 'Sir', 'Bar', '1Macc', '2Macc'] },
  { title: 'grGospels', testament: 'NT', ids: ['Matt', 'Mark', 'Luke', 'John', 'Acts'] },
  { title: 'grPaul', testament: 'NT', ids: ['Rom', '1Cor', '2Cor', 'Gal', 'Eph', 'Phil', 'Col', '1Thess', '2Thess', '1Tim', '2Tim', 'Titus', 'Phlm', 'Heb'] },
  { title: 'grGeneral', testament: 'NT', ids: ['Jas', '1Pet', '2Pet', '1John', '2John', '3John', 'Jude', 'Rev'] },
];

/** What Arabic Bibles write for a book, where it does not begin the book's name here. */
const SHORT: Record<string, string> = {
  مز: 'Ps', مزمور: 'Ps', تك: 'Gen', خر: 'Exod', لا: 'Lev', عد: 'Num', تث: 'Deut', اش: 'Isa', ار: 'Jer', حز: 'Ezek', دا: 'Dan',
  مت: 'Matt', متي: 'Matt', مر: 'Mark', لو: 'Luke', يو: 'John', اع: 'Acts', رو: 'Rom', عب: 'Heb', يع: 'Jas', رؤ: 'Rev', رويا: 'Rev',
  psalm: 'Ps',
};

/** The same word however it is typed: no vowel marks, one form of alef, ya and ta marbuta; Arabic digits as 0-9. */
export function cleanName(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, ' ')
    .trim();
}

/** The books a word could mean: the short form first, then names beginning with it, then names holding it. */
export function findBooks(query: string, books: Book[]): Book[] {
  const q = cleanName(query);
  if (!q) return [];
  const names = (b: Book) => [cleanName(b.ar), cleanName(b.en), cleanName(b.id)];
  const short = books.filter((b) => SHORT[q] === b.id);
  const starts = books.filter((b) => names(b).some((n) => n.startsWith(q) || n.replace(/^ال/, '').startsWith(q)));
  const inside = books.filter((b) => names(b).some((n) => n.includes(q)));
  return [...new Set([...short, ...starts, ...inside])];
}

/** A book with a chapter and perhaps a verse, or null when the words do not name a chapter that exists. */
export function parseReference(query: string, books: Book[]): { book: Book; chapter: number; verse: number | null } | null {
  const m = cleanName(query).match(/^(.*?\D)\s*(\d+)(?:\s*[:：.,،\s]\s*(\d+))?$/);
  if (!m || !/\p{L}/u.test(m[1])) return null;
  const book = findBooks(m[1], books)[0];
  const chapter = Number(m[2]);
  if (!book || chapter < 1 || chapter > book.chapters) return null;
  const verse = m[3] ? Number(m[3]) : null;
  return { book, chapter, verse: verse && verse > 0 ? verse : null };
}
