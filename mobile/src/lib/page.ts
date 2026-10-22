// The page the reader has open (what it is, its passage and some of its text), so the Bible Helper can answer
// "explain this" from any screen. A screen sets it while it is in view (usePage); the Ask button pins it just before
// the helper opens over the page, since the page then leaves view.
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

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
      return () => {
        if (current === p) current = null;
      };
    }, [info]),
  );
}
