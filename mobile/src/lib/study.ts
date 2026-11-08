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
