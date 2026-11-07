// The floating bars while reading: scrolling down the Bible puts the tab bar and the Ask button away, so only the words
// are on the page, and scrolling back up brings them back (app/(tabs)/bible.tsx says when, components/BarsMotion.tsx moves them).
import { useSyncExternalStore } from 'react';

let away = false;
const listeners = new Set<() => void>();

export function setBarsAway(value: boolean) {
  if (away === value) return;
  away = value;
  listeners.forEach((l) => l());
}

export function useBarsAway(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => away,
    () => away,
  );
}
