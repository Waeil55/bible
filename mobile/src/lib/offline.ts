// What can be kept on the phone for reading with no connection, as packs of data files (paths under the API base).
import { iso, parseDay, addDays } from './plans';
import type { Book } from './types';

export type PackId = 'bible' | 'explanations' | 'agpeya' | 'synaxarium' | 'readings' | 'translation';

/** Approximate sizes, to say what a download costs before it starts (megabytes). */
export const PACK_MB: Record<PackId, number> = { bible: 23, explanations: 180, agpeya: 1, synaxarium: 5, readings: 14, translation: 5 };

const e = encodeURIComponent;

/** The Bible in Arabic and English: every chapter, and the whole text for search. */
export function biblePack(books: Book[]): string[] {
  const out = ['bible-text/ar.json', 'bible-text/en.json'];
  for (const b of books) for (let c = 1; c <= b.chapters; c++) out.push(`chapter/${e(b.id)}/${c}.json`);
  return out;
}

/** Every pastor's explanation: each book's introduction (chapter 0) and every chapter. */
export function explanationsPack(books: Book[]): string[] {
  const out: string[] = [];
  for (const b of books) for (let c = 0; c <= b.chapters; c++) out.push(`commentary/${e(b.id)}/${c}.json`);
  return out;
}

export const agpeyaPack = (langs: string[], hours: string[]): string[] => langs.flatMap((l) => [`agpeya/${l}.json`, ...hours.map((h) => `agpeya/${l}/${e(h)}.json`)]);

/** The Synaxarium of every day of the Coptic year (12 months of 30 days and the little month of 5 or 6). */
export function synaxariumPack(langs: string[]): string[] {
  const days: string[] = [];
  for (let m = 1; m <= 13; m++) for (let d = 1; d <= (m === 13 ? 6 : 30); d++) days.push(`${m}-${d}`);
  return langs.flatMap((l) => days.map((k) => `synaxarium/${l}/${k}.json`));
}

/** The daily readings from today for a year (the dates the website has). */
export function readingsPack(langs: string[], known: string[], from = new Date(), days = 365): string[] {
  const start = iso(parseDay(null, from));
  const end = iso(addDays(parseDay(null, from), days - 1));
  const dates = known.filter((d) => d >= start && d <= end).sort();
  return langs.flatMap((l) => [`katameros/${l}/index.json`, ...dates.map((d) => `katameros/${l}/${d}.json`)]);
}

/** A translation in another language: one file per book. */
export const translationPack = (code: string, books: string[]): string[] => books.map((b) => `text/${e(code)}/${e(b)}.json`);
