// Listening to a chapter: the website's human recordings (St-Takla.org for Arabic, LibriVox for English).
// A recording may hold several chapters; start/end mark this chapter, and timing.starts the start of each verse,
// so the verse being read is followed on the page. timing.wd (most Arabic and English recordings, timed offline by
// tools/timings/align.py) gives the time of every word of each verse (its words split at spaces), so the word is followed too.
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

import { enc, getJSON } from './api';
import { claimAudio } from './player';

interface AudioInfo {
  url: string;
  start?: number;
  end?: number;
  timing?: { starts?: number[]; start?: number; end?: number; wd?: number[][] | null };
  credit?: { name: string; url: string };
}

let modeSet = false;

// lang: the Bible being read (ar, en, or a translation with recordings: de, es, he, la, nl, zh-Hans…)
export function useChapterAudio(book: string, chapter: number, lang: string, title: string, onEnded: () => void) {
  const player = useAudioPlayer(null, { updateInterval: 150 });
  const status = useAudioPlayerStatus(player);
  const key = `${lang}/${book}/${chapter}`;
  // what was loaded belongs to one chapter and language; another chapter starts empty (playing goes on only when asked)
  const [loaded, setLoaded] = useState<{ key: string; info: AudioInfo | null; unavailable: boolean } | null>(null);
  const info = loaded?.key === key ? loaded.info : null;
  const unavailable = loaded?.key === key && loaded.unavailable;
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const onEnd = useEffectEvent(onEnded);
  const keyRef = useRef(key);
  useEffect(() => {
    keyRef.current = key;
  }, [key]);

  const play = useCallback(async () => {
    setLoading(true);
    try {
      if (!modeSet) {
        await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }).catch(() => undefined);
        modeSet = true;
      }
      const k = `${lang}/${book}/${chapter}`;
      const a = await getJSON<AudioInfo>(`audio/${lang}/${enc(book)}/${chapter}.json`).catch(() => null);
      if (k !== keyRef.current) return;
      if (!a || !a.url) {
        setLoaded({ key: k, info: null, unavailable: true });
        return;
      }
      setLoaded({ key: k, info: a, unavailable: false });
      player.replace({ uri: a.url });
      await player.seekTo(a.start || 0).catch(() => undefined);
      // the hymns and sermons player stops; and this stops if they start
      claimAudio('chapter', () => {
        try {
          player.pause();
        } catch {
          /* released */
        }
        setActive(false);
      });
      player.play();
      try {
        player.setActiveForLockScreen(true, { title, artist: a.credit?.name || 'Agape Bible' });
      } catch {
        /* lock screen controls are optional */
      }
      setActive(true);
    } finally {
      setLoading(false);
    }
  }, [book, chapter, lang, player, title]);

  const stop = useCallback(() => {
    try {
      player.pause();
    } catch {
      /* already stopped */
    }
    setActive(false);
  }, [player]);

  // the end of this chapter inside a longer recording, or the end of the file
  useEffect(() => {
    if (!active || !info) return;
    const end = info.end || info.timing?.end;
    const sub = player.addListener('playbackStatusUpdate', (s) => {
      if ((end && s.currentTime >= end) || s.didJustFinish) {
        stop();
        onEnd();
      }
    });
    return () => sub.remove();
  }, [active, info, player, stop]);

  useEffect(() => () => {
    try {
      player.pause();
    } catch {
      /* released */
    }
  }, [player]);

  const { verse, word } = active ? placeIn(info?.timing, status.currentTime) : { verse: 0, word: -1 };
  return { play, stop, active: active && !!info, loading: loading || (active && status.isBuffering), playing: active && !!info && status.playing, verse, word, unavailable, credit: info?.credit };
}

// the verse (1-based, 0: before the first) and the word in it (0-based, -1: not timed word by word) at a time in the recording
export function placeIn(timing: AudioInfo['timing'], time: number): { verse: number; word: number } {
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
