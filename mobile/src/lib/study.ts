// The Bible study data (built by tools/build-study.js from public-domain sources): cross-references, the Hebrew and Greek
// words behind the King James text, and the topics. One small file per chapter, kept on the phone once read.
import { bookById, loadChapter } from '../engine';
import { enc, getJSON } from './api';
import type { Lang } from './types';

export type WordKind = 'H' | 'G';

export interface StudyRefs {
  /** the chapter's outline: [verse, what happens there] (English) */
  o: [number, string][];
  /** verse -> [the words it is about (English), the references] */
  v: Record<string, [string, string[]][]>;
  /** verse -> numbers of the topics that name it */
  t: Record<string, number[]>;
}
export interface StudyWords {
  /** verse -> the King James text, numbered words written {word|7225} */
  e: Record<string, string>;
  /** verse -> the Greek, written the same way (New Testament) */
  g?: Record<string, string>;
}
export interface LexEntry {
  /** the word in its own letters (Greek; the public-domain Hebrew dictionary has letters only in Latin) */
  w: string;
  x: string;
  p: string;
  d: string;
  k: string;
  s: number[];
}
export interface WordUses {
  n: number;
  r: [string, number][];
  v: string[];
}
export interface TopicsIndex {
  names: string[];
  featured: [number, string][];
}
/** One line of a topic: words, and references written "#Exod.6.16-20". */
export type TopicLine = string[];

const shard = (n: number) => Math.floor(n / 100);

export const loadStudyRefs = (book: string, chapter: number) => getJSON<StudyRefs>(`study/refs/${enc(book)}/${chapter}.json`);
export const loadStudyWords = (book: string, chapter: number) => getJSON<StudyWords>(`study/words/${enc(book)}/${chapter}.json`);
export const loadTopicsIndex = () => getJSON<TopicsIndex>('study/topics/index.json');
export const loadEnglishWords = () => getJSON<Record<string, string[]>>('study/lexicon/english.json');

export async function loadLexEntry(kind: WordKind, n: number): Promise<LexEntry | null> {
  const file = await getJSON<Record<string, LexEntry>>(`study/lexicon/${kind}/${shard(n)}.json`);
  return file?.[n] ?? null;
}
export async function loadWordUses(kind: WordKind, n: number): Promise<WordUses | null> {
  const file = await getJSON<Record<string, WordUses>>(`study/uses/${kind}/${shard(n)}.json`);
  return file?.[n] ?? null;
}
export async function loadTopic(n: number): Promise<TopicLine[] | null> {
  const file = await getJSON<Record<string, TopicLine[]>>(`study/topics/${shard(n)}.json`);
  return file?.[n] ?? null;
}

// ---------- numbered words ----------
export interface WordPiece {
  text: string;
  n?: number;
}
/** "In the {beginning|7225} God" -> the words in order, with their numbers. */
export function piecesOf(verse: string): WordPiece[] {
  const out: WordPiece[] = [];
  const re = /\{([^|}]+)\|(\d+)\}/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(verse))) {
    if (m.index > last) out.push({ text: verse.slice(last, m.index) });
    out.push({ text: m[1], n: Number(m[2]) });
    last = m.index + m[0].length;
  }
  if (last < verse.length) out.push({ text: verse.slice(last) });
  return out;
}

/** "G26", "h430", "430" (with the testament it belongs to) -> the word's kind and number; null when it is not a number. */
export function wordId(s: string, otherwise: WordKind = 'H'): { kind: WordKind; n: number } | null {
  const m = /^\s*([hgHG])?\s*0*(\d{1,5})\s*$/.exec(s);
  if (!m) return null;
  const n = Number(m[2]);
  if (!n) return null;
  const k = m[1]?.toUpperCase();
  return { kind: k === 'G' ? 'G' : k === 'H' ? 'H' : otherwise, n };
}

// ---------- references ----------
export interface Place {
  book: string;
  chapter: number;
  verse: number;
  endChapter: number;
  endVerse: number;
}
/** "Ps.33.6", "Isa.40.12-14", "Gen.1.1-2.3" -> where it points. */
export function parseRef(ref: string): Place | null {
  const m = /^([^.]+)\.(\d+)\.(\d+)(?:-(?:(\d+)\.)?(\d+))?$/.exec(ref);
  if (!m) return null;
  const chapter = Number(m[2]);
  const verse = Number(m[3]);
  return { book: m[1], chapter, verse, endChapter: m[4] ? Number(m[4]) : chapter, endVerse: m[5] ? Number(m[5]) : verse };
}

export function refLabel(ref: string, lang: Lang): string {
  const p = parseRef(ref);
  if (!p) return ref;
  const b = bookById(p.book);
  const name = b ? b[lang] : p.book;
  if (p.endChapter === p.chapter && p.endVerse === p.verse) return `${name} ${p.chapter}:${p.verse}`;
  const range = p.endChapter !== p.chapter ? `${p.chapter}:${p.verse}-${p.endChapter}:${p.endVerse}` : `${p.chapter}:${p.verse}-${p.endVerse}`;
  // in Arabic text a range would read backwards ("21-5:19") unless its numbers are kept together
  return lang === 'ar' ? `${name} \u2066${range}\u2069` : `${name} ${range}`;
}

/** The words of a reference in the language being read; a reference running into the next chapter ends with an ellipsis. */
export async function refText(ref: string, arabic: boolean): Promise<string> {
  const p = parseRef(ref);
  if (!p) return '';
  const ch = await loadChapter(p.book, p.chapter);
  const verses = ch?.verses || [];
  const last = p.endChapter === p.chapter ? p.endVerse : verses.length;
  const words = verses.filter((v) => v.n >= p.verse && v.n <= last).map((v) => (arabic ? v.ar : v.en)).join(' ');
  return p.endChapter !== p.chapter && words ? `${words} …` : words;
}

// The Bible timeline (data/study/timeline.json, written for the app): eras of events, each with its verses.
export interface TimelineEvent {
  /** the year, negative before Christ; none when no date can be set */
  y?: number;
  /** the end of a span */
  y2?: number;
  /** a date historians agree on; every other date is "about" */
  exact?: boolean;
  /** told by the Church's tradition or by history rather than by the Bible */
  from?: 'tradition' | 'history';
  en: string;
  ar: string;
  enNote: string;
  arNote: string;
  refs: string[];
}
export interface TimelineEra {
  id: string;
  en: string;
  ar: string;
  enNote?: string;
  arNote?: string;
  events: TimelineEvent[];
}
export const loadTimeline = () => getJSON<{ eras: TimelineEra[] }>('study/timeline.json');

/** "about 1446 BC", "about 6–4 BC", "AD 70", "نحو 30 م", "سنة 722 ق.م" (nothing for an undated event). */
export function yearLabel(e: { y?: number; y2?: number; exact?: boolean }, lang: Lang): string {
  if (e.y === undefined) return '';
  const bc = e.y < 0;
  const span = e.y2 !== undefined ? `${Math.abs(e.y)}–${Math.abs(e.y2)}` : String(Math.abs(e.y));
  if (lang === 'ar') return `${e.exact ? 'سنة' : 'نحو'} ${span} ${bc ? 'ق.م' : 'م'}`;
  const when = bc ? `${span} BC` : `AD ${span}`;
  return e.exact ? when : `about ${when}`;
}

/** The dates an era runs across, from its first dated event to its last ("" when none is dated). */
export function eraSpan(era: TimelineEra, lang: Lang): string {
  const dated = era.events.filter((e) => e.y !== undefined);
  if (!dated.length) return '';
  const from = dated[0].y as number;
  const lastOne = dated[dated.length - 1];
  const to = lastOne.y2 ?? (lastOne.y as number);
  if (from === to) return yearLabel({ y: from }, lang);
  // a span across the birth of Christ names both sides
  if (from < 0 && to > 0) return lang === 'ar' ? `نحو ${-from} ق.م – ${to} م` : `about ${-from} BC – AD ${to}`;
  return yearLabel({ y: from, y2: to }, lang);
}

/** Where the timeline touches a chapter: [era, event] of every event with a verse in it. */
export function timelineIn(eras: TimelineEra[], book: string, chapter: number): [number, number][] {
  const found: [number, number][] = [];
  eras.forEach((era, i) => era.events.forEach((e, j) => {
    if (e.refs.some((r) => { const p = parseRef(r); return !!p && p.book === book && chapter >= p.chapter && chapter <= p.endChapter; })) found.push([i, j]);
  }));
  return found;
}
