// The verse of the day: one of the Church's best-loved verses, the same for everyone on a given day.
// The list (votd-refs.json) is only references; the text comes from the Bible the reader reads.
import refs from './votd-refs.json';

export interface VerseRef {
  book: string;
  chapter: number;
  verse: number;
}

export const VOTD_REFS: VerseRef[] = (refs as string[]).map((r) => {
  const [book, c, v] = r.split('.');
  return { book, chapter: Number(c), verse: Number(v) };
});

/** Days since 1 January 2000 in the reader's own calendar, so the verse changes at their midnight. */
export function dayNumber(d = new Date()): number {
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2000, 0, 1)) / 864e5);
}

/** The verse for a day: it walks the list with a fixed stride, so neighbouring days get different books. */
export function verseOfTheDay(d = new Date()): VerseRef {
  const n = VOTD_REFS.length;
  const step = 97; // prime and not a factor of the list's length, so every verse comes once per round
  return VOTD_REFS[(((dayNumber(d) * step) % n) + n) % n];
}
