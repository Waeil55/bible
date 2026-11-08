// Reading aloud: a pastor's explanation, a chapter of a church book, a saint's story, a dictionary entry, a helper's
// answer. It plays in the app's one player (lib/player.ts): sentence by sentence, with a human voice when the helper
// server has one (and the reader allowed the helper), else the most natural voice this phone has (lib/voices.ts),
// offline; with pause, the sentence before or after, speed, the mini player and the sleep timer like any recording.
import { getPlayer, pause, playText, stop, toggle, usePlayer } from './player';
import { getState } from './store';
import type { Lang } from './types';

export { sentences as pieces } from './playerParts';

/** Reads the text aloud (stopping whatever was being read or played); id: how the caller knows it. */
export function readAloud(id: string, text: string, lang: Lang, title = '') {
  const first = text.split('\n')[0].trim();
  void playText(id, title || (first.length <= 80 ? first : `${first.slice(0, 77)}…`), text, lang, getState().prefs.uiLang);
}

const readingOf = (s: ReturnType<typeof getPlayer>) => {
  const t = s.queue[s.index];
  return s.album && t?.kind === 'speech' ? t.sayId || null : null;
};
/** Stops the text being read aloud (a recording playing is left alone). */
export function stopReading() {
  if (readingOf(getPlayer())) stop();
}
/** Pauses or goes on with the text being read (it must be the one with this id). */
export function toggleReading(id: string) {
  if (readingOf(getPlayer()) !== id) return;
  if (getPlayer().want) pause();
  else void toggle();
}

/** What is being read aloud now (its id, playing or paused), or null; useReading follows it. */
export const nowReading = () => readingOf(getPlayer());
export const useReading = (): string | null => usePlayer(readingOf);
/** Whether the text being read aloud is sounding (or about to), not paused. */
export const useReadingOn = (): boolean => usePlayer((s) => !!readingOf(s) && s.want);
