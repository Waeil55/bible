// The page the reader has open (what it is, its passage and some of its text), so the Bible Helper can answer
// "explain this" from any screen. A screen sets it while it is in view (usePage); the Ask button pins it just before
// the helper opens over the page, since the page then leaves view.
import { useFocusEffect } from 'expo-router';
import { useCallback, useSyncExternalStore } from 'react';

export interface PageInfo {
  /** what is open, in the app's language ("Matthew 5:8 — Fr. Tadros Y. Malaty") */
  title: string;
  /** some of its text, as the reader sees it (kept short) */
  text?: string;
  book?: string;
  chapter?: number;
  verse?: number | null;
}

const MAX_TEXT = 6000;
let current: PageInfo | null = null;
let pinned: PageInfo | null = null;
// the open page with all its text (to be read aloud), and who wants to know when it changes
let whole: PageInfo | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

export const getPage = (): PageInfo | null => current;

/** The page the helper was opened over (taken once by the helper). */
export function takePinnedPage(): PageInfo | null {
  const p = pinned;
  pinned = null;
  return p;
}

/** Keeps the open page for the helper that is about to open. */
export function pinPage(): void {
  pinned = current;
}

/** Gives the helper that is about to open this page instead (what a button is about, e.g. today's readings). */
export function pinPageAs(info: PageInfo): void {
  pinned = { ...info, text: info.text ? info.text.slice(0, MAX_TEXT) : undefined };
}

/** The plain words of an explanation's HTML. */
export function plainText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|h\d|li|div)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

/** Sets the open page while the screen is in view. Pass a memoised value, or null while it loads. */
export function usePage(info: PageInfo | null): void {
  useFocusEffect(
    useCallback(() => {
      const p = info ? { ...info, text: info.text ? info.text.slice(0, MAX_TEXT) : undefined } : null;
      current = p;
      whole = info;
      changed();
      return () => {
        if (current === p) current = null;
        if (whole === info) {
          whole = null;
          changed();
        }
      };
    }, [info]),
  );
}

/** The open page with all its text (for reading it aloud), kept up to date. */
export function useWholePage(): PageInfo | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => whole,
    () => whole,
  );
}
