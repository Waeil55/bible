// Reading aloud: a pastor's explanation, a chapter of a church book, a saint's story, a dictionary entry, a helper's
// answer. With a human voice when the helper server has one (its OpenAI key may use a voice model, and the reader
// allowed the helper), played like a recording; otherwise with the most natural voice this phone has (lib/voices.ts:
// Apple's Premium and Enhanced voices, Google's network voices), offline. Long texts are read a piece at a time, and
// only one text (or recording) plays at a time.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useSyncExternalStore } from 'react';

import { speechUrl, voiceAvailable } from '../engine';
import { aiChoiceNow } from './consent';
import { claimAudio } from './player';
import type { Lang } from './types';
import { bestVoice } from './voices';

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

// ---------- the human voice: the helper's recordings, played one after another ----------
let player: AudioPlayer | null = null;
let onEnd: (() => void) | null = null;
function voicePlayer(): AudioPlayer {
  if (!player) {
    player = createAudioPlayer(null, { updateInterval: 500 });
    player.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish && onEnd) onEnd();
    });
  }
  return player;
}

async function readWithVoice(mine: number, parts: string[], lang: Lang): Promise<boolean> {
  await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }).catch(() => undefined);
  const p = voicePlayer();
  // the next piece is asked for while this one plays, so there is no wait between them
  let next: Promise<string> | null = speechUrl(parts[0], lang);
  for (let i = 0; i < parts.length; i++) {
    const url = await next!;
    if (mine !== run) return true;
    next = i + 1 < parts.length ? speechUrl(parts[i + 1], lang) : null;
    next?.catch(() => undefined);
    await new Promise<void>((done) => {
      onEnd = done;
      p.replace({ uri: url });
      p.play();
    });
    if (mine !== run) return true;
  }
  return true;
}

// ---------- the phone's own voice ----------
async function readWithPhone(mine: number, parts: string[], lang: Lang) {
  const voice = await bestVoice(lang);
  const say = (i: number) => {
    if (mine !== run) return;
    if (i >= parts.length) return set(null);
    Speech.speak(parts[i], {
      language: lang === 'ar' ? 'ar' : 'en-US',
      voice,
      rate: lang === 'ar' ? 0.9 : 0.95,
      pitch: 0.95,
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

/** Reads the text aloud (stopping whatever was being read or played). */
export function readAloud(id: string, text: string, lang: Lang) {
  stopSound();
  const mine = ++run;
  const parts = pieces(text, 1200);
  set(id);
  claimAudio('voice', stopReading);
  void (async () => {
    const human = (await aiChoiceNow()) === 'yes' && (await voiceAvailable().catch(() => false));
    if (human) {
      try {
        await readWithVoice(mine, parts, lang);
        if (mine === run) set(null);
        return;
      } catch {
        if (mine !== run) return; // stopped meanwhile
        // the voice failed (offline, or the server's limit): the phone reads instead
      }
    }
    if (mine === run) await readWithPhone(mine, parts, lang);
  })();
}

function stopSound() {
  void Speech.stop();
  onEnd = null;
  if (player) player.pause();
}
export function stopReading() {
  run++;
  stopSound();
  set(null);
}

/** What is being read aloud now (its id), or null; useReading follows it. */
export const nowReading = () => reading;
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
