// Shapes of the data files the website publishes under /bible/api/ (see tools/build-static.js).

export type Lang = 'ar' | 'en';
export type Testament = 'OT' | 'NT' | 'DC';

export interface Book {
  id: string;
  en: string;
  ar: string;
  testament: Testament;
  chapters: number;
}

export interface Verse {
  n: number;
  ar: string;
  en: string;
}

export interface Chapter {
  book: Book;
  chapter: number;
  verses: Verse[];
}

export interface AuthorInfo {
  id: string;
  ar: string;
  en: string;
  short?: { ar: string; en: string };
}

export interface AppConfig {
  authors: Record<string, AuthorInfo>;
}

/** A pastor's explanation of a chapter, in Arabic and (when published) English. */
export interface ChapterExplanation {
  author: string;
  ar: { html: string; chars?: number; source?: string } | null;
  en: { html: string; source?: string; sourceName?: string; range?: string | null } | null;
  source?: string;
}

export interface VerseSegment {
  html: string;
  verses: [number, number];
  exact: boolean;
}

export interface VerseExplanation {
  author: string;
  source: string | null;
  ar: VerseSegment | null;
  en: VerseSegment | null;
  enSource: { source?: string; sourceName?: string } | null;
  hasChapter: { ar: boolean; en: boolean };
}

export type ReadingItem =
  | { k: 'h'; l: number; t: string }
  | { k: 'n'; t: string }
  | { k: 'r'; ref: string; book: string; c: number; v: number; verses: [number, number, string][] };

export interface Readings {
  date: string;
  weekday: number;
  coptic: { y?: number; m: number; d: number; month: string };
  prev: string;
  next: string;
  range: { from: string; to: string } | null;
  approx: string | null;
  title: string;
  items: ReadingItem[];
}

export interface Saint {
  title: string;
  paras: string[];
  end?: string;
}

export interface Synaxarium {
  coptic: { y?: number; m: number; d: number; month: string };
  date: string | null;
  prev: { m: number; d: number };
  next: { m: number; d: number };
  months: string[];
  heading: string;
  intro: string;
  saints: Saint[];
}

export interface AgpeyaHourInfo {
  id: string;
  title: string;
  sections: string[];
}

export interface AgpeyaHour extends Omit<AgpeyaHourInfo, 'sections'> {
  /** an hour's sections come with where they start in the recording (seconds); the list of hours has titles only */
  sections: (string | { title: string; at?: number })[];
  html: string;
  source: string;
}

export interface ChapterAudio {
  url: string;
  start?: number;
  end?: number;
  credit?: { name: string; url: string };
}

export interface LibraryCatalog {
  categories: { id: string; title: string; note?: string; sections: { title: string; books: string[] }[] }[];
  books?: Record<string, { t: string; a?: string; by?: string; chapters?: number }>;
}

export interface LibraryBook {
  id: string;
  t: string;
  a?: string;
  /** its translator or editor */
  by?: string;
  src?: string;
  /** why it is free of copyright (the free books: tools/fetch-free-library.js) */
  pd?: string;
  ch: { t: string; n: number }[];
}

export interface DictionaryIndex {
  lang: Lang;
  name: string;
  letters: string[];
  count: number;
  rows: [string, string, string, number][];
}

export interface DictionaryEntry {
  id: string;
  t: string;
  h: string;
}

/** Hymns and sermons (the website's media catalogue, api/media/<lang>.json and api/media/<lang>/<album>.json). */
export interface MediaAlbumInfo {
  id: string;
  title: string;
  by: string;
  group: string | null;
  lang: string;
  count: number;
  duration: number;
}
export interface MediaIndex {
  categories: { id: string; title: string; albums: MediaAlbumInfo[] }[];
}
export interface MediaAlbum {
  id: string;
  cat: string;
  catTitle: string;
  title: string;
  by: string;
  lang: string;
  duration: number;
  source: { name: string; url: string; licence: string };
  tracks: { n: number; title: string; url: string; d: number | null; by: string }[];
}
