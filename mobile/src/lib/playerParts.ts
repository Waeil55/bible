// The player's arithmetic, apart from any sound (lib/player.ts), so it can be tested: a text in sentences and when each
// is reached, the chapter after or before a chapter, and the verse and word at a time in a recording.
import type { Book } from './types';

/** Where the verses (and their words) are in a recording: tools/timings/align.py, or measured by the website. */
export interface Timing {
  starts?: number[];
  start?: number;
  end?: number;
  /** wd[v][i]: the time of word i of verse v+1 (the verse's words split at spaces) */
  wd?: number[][] | null;
}

const ENDS = /[.!?؟…]+["'»”’)\]]*$/;
/** A dot that does not end a sentence: a title or short form ("St.", "Fr.", "cf.", "i.e.") or an initial ("Y."). */
const SHORT = /^[("'«“‘]*(?:[A-Z]|St|Sts|Fr|Frs|Mr|Mrs|Ms|Dr|Rev|Revs|Bp|Abp|Abba|Anba|No|Nos|vs|cf|ch|chs|vv?|pp?|ed|eds|trans|vol|i\.e|e\.g|ibid|Gen|Ex|Lev|Num|Deut|Matt|Mk|Lk|Jn|Rom|Cor|Gal|Eph|Phil|Col|Thess|Tim|Heb|Pet|Ps|Prov|Isa|Jer|Ezek|Dan)\.$/;

/**
 * The text in sentences of at most `max` letters (a longer one is cut at a comma, else at a space), short ones
 * ("Amen.", "1.") kept with the one before. Reading aloud goes sentence by sentence, so it can pause, go back or on.
 */
export function sentences(text: string, max = 280): string[] {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  if (!flat) return [];
  const out: string[] = [];
  let cur = '';
  for (const w of flat.split(' ')) {
    cur = cur ? `${cur} ${w}` : w;
    if (ENDS.test(w) && !SHORT.test(w) && cur.length >= 12) {
      out.push(cur);
      cur = '';
    }
  }
  // a short last piece ("Amen.") stays with the sentence before it
  if (cur && cur.length < 12 && out.length) out[out.length - 1] += ` ${cur}`;
  else if (cur) out.push(cur);
  const cut: string[] = [];
  for (let s of out) {
    while (s.length > max) {
      const part = s.slice(0, max);
      const at = Math.max(part.lastIndexOf('، '), part.lastIndexOf(', '), part.lastIndexOf('؛ '), part.lastIndexOf('; '), part.lastIndexOf(': '));
      const end = at > max / 3 ? at + 1 : part.lastIndexOf(' ') > 0 ? part.lastIndexOf(' ') : max;
      cut.push(s.slice(0, end).trim());
      s = s.slice(end).trim();
    }
    if (s) cut.push(s);
  }
  return cut;
}

/** Letters read in a second at speed 1 (a calm reading voice), to say how long a text takes and where in it a time falls. */
export const READ_CPS = 13;

/** When each sentence starts (seconds at speed 1), and one more: the end of the text. */
export function sentenceTimes(parts: string[]): number[] {
  const out = [0];
  for (const p of parts) out.push(out[out.length - 1] + Math.max(1, (p.length + 2) / READ_CPS));
  return out;
}

/** The sentence a time falls in. */
export function sentenceAt(times: number[], seconds: number): number {
  let i = 0;
  while (i + 2 < times.length && times[i + 1] <= seconds) i++;
  return i;
}

/** The sentences a human voice reads in one go from `first` (up to `max` letters): the index after the last one. */
export function groupEnd(parts: string[], first: number, max = 1000): number {
  let n = 0;
  let i = first;
  while (i < parts.length && (i === first || n + parts[i].length <= max)) n += parts[i++].length + 1;
  return i;
}

export interface Place {
  book: string;
  chapter: number;
}

/** The chapter `delta` chapters on (+1 the next, -1 the one before), across books in the Bible's order; null past the ends. */
export function chapterStep(books: Book[], book: string, chapter: number, delta: 1 | -1): Place | null {
  const i = books.findIndex((b) => b.id === book);
  const cur = books[i];
  if (!cur) return null;
  const ch = chapter + delta;
  if (ch >= 1 && ch <= cur.chapters) return { book, chapter: ch };
  const b = books[i + delta];
  if (!b) return null;
  return { book: b.id, chapter: delta > 0 ? 1 : b.chapters };
}

/** The verse (1-based, 0: before the first) and the word in it (0-based, -1: not timed word by word) at a time in the recording. */
export function placeIn(timing: Timing | null | undefined, time: number): { verse: number; word: number } {
  let verse = 0;
  const starts = timing?.starts;
  if (starts) for (let i = 0; i < starts.length; i++) if (starts[i] <= time + 0.15) verse = i + 1;
  let word = -1;
  const times = verse ? timing?.wd?.[verse - 1] : undefined;
  if (times && times.length) {
    word = 0;
    for (let i = 1; i < times.length; i++) if (times[i] <= time + 0.1) word = i;
  }
  return { verse, word };
}

/** When verse n (1-based) starts in the recording, or null when the verses are not timed. */
export function verseTime(timing: Timing | null | undefined, n: number): number | null {
  const t = timing?.starts?.[n - 1];
  return typeof t === 'number' ? t : null;
}
