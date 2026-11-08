// Where the reader left off, on this device: the verse at the top of the Bible reader, and the last other page they
// were reading (an Agpeya hour, a library chapter, the day's readings…). The Continue card on the first page goes back
// there. Kept apart from the saved history: it changes at every verse scrolled, and has no reason to go to the account.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import type { IconName } from '../components/Icon';

const KEY = 'agape.place';

export interface ReadingPlace {
  book: string;
  chapter: number;
  verse: number;
}
export interface OtherPlace {
  /** the page's address, as it opens again */
  path: string;
  title: string;
}
export interface Place {
  reading: ReadingPlace | null;
  other: OtherPlace | null;
}

let place: Place = { reading: null, other: null };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;

function changed() {
  listeners.forEach((l) => l());
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void AsyncStorage.setItem(KEY, JSON.stringify(place)).catch(() => undefined), 500);
}

let loading: Promise<void> | null = null;

/** Reads the saved place the first time it is asked for; the same promise after that. */
export function loadPlace(): Promise<void> {
  loading ??= readPlace();
  return loading;
}

async function readPlace(): Promise<void> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) || 'null');
    if (!saved || typeof saved !== 'object') return;
    const r = saved.reading;
    const o = saved.other;
    place = {
      reading: r && typeof r.book === 'string' && r.chapter > 0 && r.verse > 0 ? r : null,
      other: o && typeof o.path === 'string' && typeof o.title === 'string' && READING_PAGE.test(o.path) ? o : null,
    };
    listeners.forEach((l) => l());
  } catch {
    /* a damaged value: nothing to go back to */
  }
}

export const getPlace = (): Place => place;

export function usePlace(): Place {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => place,
    () => place,
  );
}

export function rememberVerse(book: string, chapter: number, verse: number) {
  const r = place.reading;
  if (r && r.book === book && r.chapter === chapter && r.verse === verse) return;
  place = { ...place, reading: { book, chapter, verse } };
  changed();
}

/** The pages made to be read and worth going back to (forms, settings and lists are not). */
const READING_PAGE = /^\/(agpeya\/[^/?]+|library\/[^/?]+\/[^/?]+|readings|dictionary\/[^/?]+|explain\/[^/?]+\/[^/?]+|verse\/[^/?]+\/[^/?]+\/[^/?]+)(\?|$)/;

export function rememberPage(path: string, title: string) {
  if (!READING_PAGE.test(path) || !title) return;
  if (place.other?.path === path && place.other.title === title) return;
  place = { ...place, other: { path, title } };
  changed();
}

/** The icon of what a page is. */
export function placeIcon(path: string): IconName {
  if (path.startsWith('/agpeya')) return 'agpeya';
  if (path.startsWith('/library')) return 'library';
  if (path.startsWith('/dictionary')) return 'dictionary';
  if (path.startsWith('/readings')) return path.includes('tab=syn') ? 'saint' : 'readings';
  return 'sparkles';
}
