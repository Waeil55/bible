// Listening to a chapter in the reader: the website's human recordings (St-Takla.org for Arabic, LibriVox for English,
// men's readings for other languages), played by the app's one player (lib/player.ts), so it goes on behind other pages
// and on the lock screen, with the mini player, speed and the sleep timer. A recording may hold several chapters; its
// timing gives the start of every verse and (timed offline by tools/timings/align.py) of every word, so the reader
// follows the verse and the word being read, and turns to the next chapter when the recording goes on to it.
import { useEffect, useRef } from 'react';

import { getPlayer, pause, placeNow, playChapter, playVerse, usePlayer, type PlayerState } from './player';
import { getState } from './store';

export { placeIn } from './playerParts';

const keyOf = (lang: string, book: string, chapter: number) => `${lang}/${book}/${chapter}`;
/** The chapter the player is on (lang/book/chapter), or ''. */
const playingKey = (s: PlayerState) => {
  const t = s.queue[s.index];
  return s.album && t?.kind === 'bible' && t.ref?.book && t.ref.chapter ? keyOf(t.ref.lang, t.ref.book, t.ref.chapter) : '';
};

/**
 * This chapter's listening. lang: the Bible being read (ar, en, or a translation with recordings). follow: the
 * player went on from this chapter to another (the next one in the recording): the reader opens that one.
 */
export function useChapterAudio(book: string, chapter: number, lang: string, follow: (book: string, chapter: number) => void) {
  const key = keyOf(lang, book, chapter);
  const here = usePlayer((s) => playingKey(s) === key);
  const want = usePlayer((s) => playingKey(s) === key && s.want);
  const playing = usePlayer((s) => playingKey(s) === key && s.playing);
  const loading = usePlayer((s) => playingKey(s) === key && s.want && (s.buffering || !s.playing));
  const unavailable = usePlayer((s) => playingKey(s) === key && s.error === 'none');
  const failed = usePlayer((s) => playingKey(s) === key && s.error === 'cant');
  const credit = usePlayer((s) => (playingKey(s) === key ? s.queue[s.index]?.by : '') || '');
  // the verse and word as one value, so the reader draws again only when either changes
  const place = usePlayer((s) => {
    if (playingKey(s) !== key) return '0:-1';
    const p = placeNow(s);
    return `${p.verse}:${p.word}`;
  });
  const [verse, word] = place.split(':').map(Number);

  // the recording went on from the chapter on screen to the next one: the reader turns the page with it
  const was = useRef('');
  const playingNow = usePlayer(playingKey);
  useEffect(() => {
    const before = was.current;
    was.current = playingNow;
    if (before === key && playingNow && playingNow !== key && getPlayer().want) {
      const [l, b, c] = playingNow.split('/');
      if (l === lang) follow(b, Number(c));
    }
  }, [playingNow, key, lang, follow]);

  const play = () => playChapter(lang, book, chapter, getState().prefs.uiLang);
  return {
    /** this chapter is in the player (playing or paused) */
    active: here,
    playing,
    /** meant to be playing (the button shows pause) */
    on: want,
    loading,
    verse,
    word,
    unavailable,
    failed,
    credit,
    play,
    pause,
    toggle: () => (want ? pause() : play()),
    fromVerse: (n: number) => (here ? playVerse(n) : playChapter(lang, book, chapter, getState().prefs.uiLang, n)),
  };
}
