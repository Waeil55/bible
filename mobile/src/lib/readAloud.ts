// Reading a page aloud with the phone's own voices (expo-speech: no connection, no recording needed): a pastor's
// explanation, a chapter of a church book, a saint's story, a dictionary entry. Long texts are spoken a piece at a
// time (phones cap how much one call may say), and only one text is read at a time.
import * as Speech from 'expo-speech';
import { useSyncExternalStore } from 'react';

import type { Lang } from './types';

let reading: string | null = null; // what is being read (an id the caller chose), or nothing
let run = 0;
const listeners = new Set<() => void>();
const set = (id: string | null) => {
  reading = id;
  listeners.forEach((l) => l());
};

/** The text in pieces of at most `max` characters, cut at the end of a sentence where possible. */
export function pieces(text: string, max = 1500): string[] {
  const out: string[] = [];
  let rest = text.replace(/\s+/g, ' ').trim();
  while (rest.length > max) {
    const part = rest.slice(0, max);
    const cut = Math.max(part.lastIndexOf('. '), part.lastIndexOf('؟ '), part.lastIndexOf('? '), part.lastIndexOf('! '), part.lastIndexOf('، '), part.lastIndexOf('; '));
    const at = cut > max / 3 ? cut + 1 : part.lastIndexOf(' ') > 0 ? part.lastIndexOf(' ') : max;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** Reads the text aloud (stopping whatever was being read). */
export function readAloud(id: string, text: string, lang: Lang) {
  void Speech.stop();
  const mine = ++run;
  const parts = pieces(text);
  set(id);
  const say = (i: number) => {
    if (mine !== run) return;
    if (i >= parts.length) return set(null);
    Speech.speak(parts[i], {
      language: lang === 'ar' ? 'ar' : 'en-US',
      rate: lang === 'ar' ? 0.92 : 0.98,
      onDone: () => say(i + 1),
      onStopped: () => {
        if (mine === run) set(null);
      },
      onError: () => {
        if (mine === run) set(null);
      },
    });
  };
  say(0);
}

export function stopReading() {
  run++;
  void Speech.stop();
  set(null);
}

/** What is being read aloud now (its id), or null. */
export function useReading(): string | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => reading,
    () => reading,
  );
}
