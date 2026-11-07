// The Bible in other languages (the website's 30 public-domain or openly licensed translations, api/bibles.json and
// api/text/<code>/<Book>.json). Arabic and English stay the app's own (with their explanations); any other
// translation is read in its own words, book names and direction, one language at a time.
import { enc, getJSON } from './api';
import type { Verse } from './types';
import { bibleFont } from './theme';

export interface Version {
  code: string;
  name: string; // the language in its own words
  ar: string; // …in Arabic
  en: string; // …in English
  dir: 'rtl' | 'ltr';
  title: string;
  ed?: { ar: string; en: string };
  licence: string;
  books: string[];
  audio?: number;
}
export interface VersionBook {
  code: string;
  book: string;
  name: string;
  chapters: string[][];
}
/** A verse of the reader, with the translation's own text when it is not Arabic or English. */
export interface ReaderVerse extends Verse {
  x?: string;
}

export const isOwn = (code: string) => code === 'ar' || code === 'en';
export const listVersions = () => getJSON<Version[]>('bibles.json');
export const loadVersionBook = (code: string, book: string) => getJSON<VersionBook>(`text/${enc(code)}/${enc(book)}.json`);

/**
 * The verses of a chapter in a translation: its own verses (their number may differ from the Arabic and English),
 * with the Arabic and English of the same verse number kept for sharing and the explanations.
 */
export function versionVerses(base: Verse[], text: string[] | undefined): ReaderVerse[] {
  if (!text) return [];
  const byN = new Map(base.map((v) => [v.n, v]));
  return text.map((x, i) => {
    const b = byN.get(i + 1);
    return { n: i + 1, ar: b?.ar || '', en: b?.en || '', x: x || '' };
  });
}

/** The text a verse shows: the translation's own, or the Arabic / English. */
export const verseText = (v: ReaderVerse, code: string) => (isOwn(code) ? (code === 'ar' ? v.ar : v.en) : v.x || '');

/** Scripts the app's two text fonts do not cover read in the system font. */
export const fontFor = (code: string): string | undefined => (code === 'ar' ? bibleFont(true) : isOwn(code) || /^(fr|es|de|it|pt|nl|la|pl|cs|hr|sr|sw|tl|vi)$/.test(code) ? 'CrimsonPro_400Regular' : undefined);
