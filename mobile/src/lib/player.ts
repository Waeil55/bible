// The app's one player, for everything that sounds: a Bible chapter's recording (followed verse by verse and word by
// word, and going on to the next chapter), an Agpeya hour, a hymn or sermon album, and any text read aloud (a pastor's
// explanation, a church book, the day's readings, a helper's answer: with the helper's human voice where it has one,
// else the phone's best voice, sentence by sentence). Every kind gets the same controls: the mini player above the
// tabs, the full player (app/player.tsx), the lock screen, speed, ±15 s, previous / next, a sleep timer and "carry on
// where I stopped". Only one thing plays at a time.
//
// Staying up: a recording that stalls (the network drops) or fails is loaded again at the same second, a few times
// with a growing wait, before the player says it can't play (with Retry); a pause by the phone (a call) is respected.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useSyncExternalStore } from 'react';

import { bookById, getBooks, speechUrl, voiceAvailable } from '../engine';
import { enc, getJSON } from './api';
import { aiChoiceNow } from './consent';
import { t as translate } from './i18n';
import { chapterStep, groupEnd, placeIn, sentenceAt, sentences, sentenceTimes, verseTime, type Timing } from './playerParts';
import type { Lang, MediaAlbum } from './types';
import { bestVoice } from './voices';

/** media: a hymn or sermon; bible: a chapter's recording; agpeya: an hour's recording; speech: a text read aloud */
export type Kind = 'media' | 'bible' | 'agpeya' | 'speech';

export interface Track {
  n: number;
  title: string;
  /** the recording ('' until a chapter's or hour's recording is looked up, and for a text read aloud) */
  url: string;
  d: number | null;
  by: string;
  kind?: Kind;
  /** a part of a longer recording (LibriVox reads several chapters a file): where it starts and ends */
  start?: number;
  end?: number;
  timing?: Timing | null;
  /** what it is: a chapter (lang, book, chapter) or an Agpeya hour (lang, hour) */
  ref?: { lang: string; book?: string; chapter?: number; hour?: string };
  /** a text read aloud: its sentences, its language, and the id its caller knows it by */
  say?: string[];
  sayLang?: Lang;
  sayId?: string;
}
export interface QueueAlbum {
  id: string;
  title: string;
  by: string;
  lang: string;
  /** the language of the titles (the app's language when they were read) */
  ui?: string;
  kind?: Kind;
}
export type Sleep = { kind: 'off' } | { kind: 'at'; at: number; minutes: number } | { kind: 'end' };
/** none: no recording of this chapter or hour; cant: it would not play (after trying again) */
export type PlayError = 'none' | 'cant' | null;

export interface PlayerState {
  album: QueueAlbum | null;
  queue: Track[];
  index: number;
  /** sounding now */
  playing: boolean;
  /** meant to be playing (the play / pause buttons show this, also while it loads or catches up) */
  want: boolean;
  buffering: boolean;
  /** seconds into the track (for a part of a longer recording: from the part's start; for a text: estimated) */
  position: number;
  duration: number;
  /** the time in the recording itself (where the verse timings are) */
  at: number;
  rate: number;
  sleep: Sleep;
  /** minutes left on the sleep timer (kept up to date here, so screens never read the clock) */
  sleepLeft: number;
  error: PlayError;
  /** a text read aloud: the sentence being read, and whose voice */
  piece: number;
  voice: 'human' | 'phone' | null;
  /** the mini player above the tab bar: in full, small (a bubble), or closed (paused and hidden until something plays) */
  mini: MiniMode;
}
export type MiniMode = 'full' | 'small' | 'hidden';

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export const PLAYBACK_RATES: readonly number[] = RATES;
const RESUME_KEY = 'agape.player';
const MINI_KEY = 'agape.player.mini';
const RATE_KEY = 'agape.player.rate';
/** how long a recording may stand still while meant to play before it is loaded again */
const STALL_MS = 12000;
const RETRIES = 3;

const blank: PlayerState = { album: null, queue: [], index: 0, playing: false, want: false, buffering: false, position: 0, duration: 0, at: 0, rate: 1, sleep: { kind: 'off' }, sleepLeft: 0, error: null, piece: 0, voice: null, mini: 'full' };
let state: PlayerState = blank;
const listeners = new Set<() => void>();
const set = (patch: Partial<PlayerState>) => {
  state = { ...state, ...patch };
  for (const l of listeners) l();
};
export const getPlayer = () => state;
export function usePlayer<T>(select: (s: PlayerState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => select(state),
    () => select(state),
  );
}
const current = (): Track | undefined => state.queue[state.index];
const kindOf = (t: Track | undefined): Kind => t?.kind || 'media';

// ---------- one sound at a time (anything else that makes sound, such as a video, claims it too) ----------
type Owner = 'media' | 'video';
const stoppers = new Map<Owner, () => void>();
/** The owner starts playing: every other owner stops. */
export function claimAudio(owner: Owner, stop: () => void) {
  stoppers.set(owner, stop);
  for (const [o, s] of stoppers) if (o !== owner) s();
}

// ---------- the recording player ----------
let player: AudioPlayer | null = null;
let loadedUrl = '';
let modeSet = false;
/** every load gets a number: work that belongs to an older one (a late answer, a finished sentence) stops */
let run = 0;
let retries = 0;
let lastMove = 0;
let lastPos = -1;
let finishing = false;
let watchdog: ReturnType<typeof setInterval> | null = null;
let sleepTimer: ReturnType<typeof setTimeout> | null = null;
let sleepTick: ReturnType<typeof setInterval> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

async function ensure(): Promise<AudioPlayer> {
  if (!modeSet) {
    modeSet = true;
    await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }).catch(() => undefined);
  }
  if (!player) {
    player = createAudioPlayer(null, { updateInterval: 250 });
    player.addListener('playbackStatusUpdate', onStatus);
  }
  return player;
}

let last: AudioStatus | null = null;
function onStatus(s: AudioStatus) {
  last = s;
  const t = current();
  if (!t || state.voice === 'phone') return;
  if (kindOf(t) === 'speech') {
    // the human voice reading a text: one recording per few sentences
    set({ playing: s.playing, buffering: s.isBuffering });
    if (s.playing) moved(s.currentTime);
    if (s.didJustFinish) humanDone?.();
    else if (s.error && state.want) humanFailed?.();
    return;
  }
  const off = t.start || 0;
  const whole = s.duration || 0;
  const duration = t.end ? t.end - off : whole ? whole - off : t.d || 0;
  set({ playing: s.playing, buffering: s.isBuffering, at: s.currentTime || 0, position: Math.max(0, (s.currentTime || 0) - off), duration: Math.max(0, duration) });
  if (s.playing) moved(s.currentTime);
  if (s.error && state.want) void recover();
  else if ((t.end && s.currentTime >= t.end - 0.05 && state.want) || s.didJustFinish) void finish();
  scheduleSave();
}

const moved = (pos: number) => {
  if (pos !== lastPos) {
    lastPos = pos;
    lastMove = Date.now();
    retries = 0;
  }
};

/**
 * The watchdog, every second while something is meant to play: a recording standing still too long (loading or
 * catching up that never ends) is loaded again where it was; one the phone paused (a call, another app, headphones
 * taken out, a media key) stays paused; a human voice that stalls hands the text to the phone's voice.
 */
function watch() {
  if (watchdog) return;
  watchdog = setInterval(() => {
    if (!state.want || state.voice === 'phone') return;
    const t = current();
    if (!t) return;
    const still = Date.now() - lastMove;
    if (kindOf(t) === 'speech') {
      if (state.voice === 'human' && still > STALL_MS * 1.5) humanFailed?.();
      return;
    }
    const s = last;
    if (s && s.isLoaded && !s.playing && !s.isBuffering && !s.error && still > 2500) set({ want: false, playing: false });
    else if (still > STALL_MS) void recover();
  }, 1000);
}

async function recover() {
  const t = current();
  if (!t) return;
  if (retries >= RETRIES) {
    stopSound();
    set({ want: false, playing: false, buffering: false, error: 'cant' });
    return;
  }
  retries++;
  const mine = run;
  lastMove = Date.now() + retries * 2000;
  // a longer wait each time (the network may be coming back)
  await new Promise((ok) => setTimeout(ok, retries * 1500));
  if (mine !== run || !state.want) return;
  loadedUrl = '';
  await load(state.index, state.position, { quiet: true });
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    if (!state.album) return;
    const raw = JSON.stringify({ album: state.album, queue: state.queue, index: state.index, position: Math.floor(state.position), rate: state.rate });
    if (raw.length < 300000) void AsyncStorage.setItem(RESUME_KEY, raw).catch(() => undefined);
  }, 3000);
}

function lockScreen(t: Track) {
  try {
    player?.setActiveForLockScreen(true, { title: t.title, artist: t.by || state.album?.by || 'Agape Bible', albumTitle: state.album?.title }, { showSeekBackward: true, showSeekForward: true });
  } catch {
    /* lock screen controls are optional */
  }
}

// ---------- what a chapter or an hour sounds like (looked up when it is about to play) ----------
interface AudioInfo {
  url: string;
  start?: number;
  end?: number;
  timing?: Timing | null;
  credit?: { name: string; url: string };
}
async function lookUp(t: Track): Promise<Track | null> {
  const r = t.ref;
  if (!r) return null;
  const rel = t.kind === 'agpeya' ? `agpeya-audio/${r.lang}/${enc(r.hour || '')}.json` : `audio/${r.lang}/${enc(r.book || '')}/${r.chapter}.json`;
  const a = await getJSON<AudioInfo>(rel).catch(() => null);
  if (!a || !a.url) return null;
  const timing = a.timing && a.timing.starts ? a.timing : null;
  return { ...t, url: a.url, start: a.start ?? timing?.start, end: a.end ?? timing?.end, timing, by: a.credit?.name || t.by };
}

function chapterTitle(ui: string, book: string, chapter: number) {
  const b = bookById(book);
  return `${(b && (ui === 'ar' ? b.ar : b.en)) || book} ${chapter}`;
}
const chapterTrack = (lang: string, ui: string, book: string, chapter: number, n: number): Track => ({ n, kind: 'bible', title: chapterTitle(ui, book, chapter), url: '', d: null, by: '', ref: { lang, book, chapter } });

// ---------- loading and playing a track ----------
/** quiet: the same text again (its sentence kept); auto: reached by going on; skipped: chapters with no recording passed over to get here */
async function load(i: number, at = 0, opts: { quiet?: boolean; auto?: boolean; play?: boolean; skipped?: number } = {}) {
  const mine = ++run;
  const play = opts.play !== false;
  let t = state.queue[i];
  if (!t) return;
  claimAudio('media', pause);
  showMini();
  stopPhone();
  set({ index: i, position: at, duration: t.d || 0, error: null, buffering: play, want: play, voice: null, ...(opts.quiet ? {} : { piece: 0 }) });
  lastMove = Math.max(lastMove, Date.now());
  watch();
  if (kindOf(t) === 'speech') {
    // the reading goes on by itself; loading is done once it has started
    void speak(mine, at);
    return;
  }
  if (!t.url) {
    const found = await lookUp(t);
    if (mine !== run) return;
    if (!found) {
      // a chapter with no recording: going on by itself, the next one plays (a few at most: offline, none would be
      // found, and the player must not run through the Bible); asked for, the reader is told
      const skipped = opts.skipped || 0;
      if (opts.auto && kindOf(t) === 'bible' && skipped < 3 && (await extend())) return load(state.index + 1, 0, { auto: true, skipped: skipped + 1 });
      set({ want: false, buffering: false, playing: false, error: 'none' });
      return;
    }
    t = found;
    set({ queue: state.queue.map((q, k) => (k === i ? found : q)), duration: found.end && found.start != null ? found.end - found.start : found.d || 0 });
  }
  const p = await ensure();
  if (mine !== run) return;
  const abs = (t.start || 0) + at;
  try {
    // the next chapter of the same file goes on from where it is (no gap); anything else is loaded
    if (loadedUrl !== t.url || !p.isLoaded) {
      p.replace({ uri: t.url });
      loadedUrl = t.url;
      if (abs > 0) await p.seekTo(abs).catch(() => undefined);
    } else if (Math.abs((p.currentTime || 0) - abs) > 1.2) await p.seekTo(abs).catch(() => undefined);
    if (mine !== run) return;
    p.setPlaybackRate(state.rate, 'high');
    if (play) p.play();
    set({ at: abs });
    lockScreen(t);
  } catch {
    if (mine === run) void recover();
  }
}

async function finish() {
  if (finishing) return;
  finishing = true;
  try {
    if (state.sleep.kind === 'end') {
      setSleep({ kind: 'off' });
      pause();
      return;
    }
    if (state.index < state.queue.length - 1 || (await extend())) await load(state.index + 1, 0, { auto: true });
    else {
      pause();
      set({ position: 0 });
    }
  } finally {
    finishing = false;
  }
}

/** A chapter at the end of the queue: the next chapter is added (across books), so listening goes on. */
async function extend(): Promise<boolean> {
  const t = state.queue[state.queue.length - 1];
  if (kindOf(t) !== 'bible' || !t.ref?.book || !t.ref.chapter) return false;
  const nx = chapterStep(getBooks(), t.ref.book, t.ref.chapter, 1);
  if (!nx) return false;
  set({ queue: [...state.queue, chapterTrack(t.ref.lang, state.album?.ui || 'en', nx.book, nx.chapter, t.n + 1)] });
  return true;
}

// ---------- a text read aloud ----------
let humanDone: (() => void) | null = null;
let humanFailed: (() => void) | null = null;
let phoneTick: ReturnType<typeof setInterval> | null = null;

const timesOf = (t: Track) => sentenceTimes(t.say || []);

/** Reads the current text from the sentence at `seconds` (estimated): the human voice when allowed and there, else the phone's. */
async function speak(mine: number, seconds: number) {
  const t = current();
  if (!t || !t.say?.length) return;
  const times = timesOf(t);
  const first = sentenceAt(times, seconds);
  set({ piece: first, position: times[first], duration: times[times.length - 1], buffering: true });
  const human = state.voice !== 'phone' && (await aiChoiceNow().catch(() => 'no')) === 'yes' && (await voiceAvailable().catch(() => false));
  if (mine !== run) return;
  if (human) {
    set({ voice: 'human' });
    const ok = await readHuman(mine, first);
    if (ok || mine !== run) return;
  }
  // no human voice, or it failed (offline, the server's limit): the phone reads on from the same sentence
  set({ voice: 'phone' });
  readPhone(mine, state.piece);
}

async function readHuman(mine: number, first: number): Promise<boolean> {
  const t = current();
  if (!t?.say) return false;
  const parts = t.say;
  const lang = t.sayLang || 'en';
  const p = await ensure();
  const times = timesOf(t);
  let i = first;
  // the next few sentences are asked for while these play, so there is no wait between them
  let next: Promise<string> | null = speechUrl(parts.slice(i, groupEnd(parts, i)).join(' '), lang);
  try {
    while (i < parts.length) {
      const to = groupEnd(parts, i);
      const url = await next!;
      if (mine !== run) return true;
      next = to < parts.length ? speechUrl(parts.slice(to, groupEnd(parts, to)).join(' '), lang) : null;
      next?.catch(() => undefined);
      set({ piece: i, position: times[i] });
      const done = await new Promise<boolean>((ok) => {
        humanDone = () => ok(true);
        humanFailed = () => ok(false);
        p.replace({ uri: url });
        loadedUrl = url;
        p.setPlaybackRate(state.rate, 'high');
        p.play();
        lockScreen(t);
      });
      humanDone = humanFailed = null;
      if (mine !== run) return true;
      if (!done) return false;
      i = to;
    }
  } catch {
    return false;
  }
  if (mine === run) void finish();
  return true;
}

function readPhone(mine: number, from: number) {
  const t = current();
  if (!t?.say) return;
  const parts = t.say;
  const lang = t.sayLang || 'en';
  const times = timesOf(t);
  void bestVoice(lang).then((voice) => {
    const say = (i: number) => {
      if (mine !== run) return;
      if (i >= parts.length) return void finish();
      const began = Date.now();
      set({ piece: i, position: times[i], playing: true, buffering: false });
      // the bar moves on while a sentence is read (the phone does not say how far it is)
      if (phoneTick) clearInterval(phoneTick);
      phoneTick = setInterval(() => {
        if (mine !== run) return;
        set({ position: Math.min(times[i + 1], times[i] + ((Date.now() - began) / 1000) * state.rate) });
      }, 500);
      Speech.speak(parts[i], {
        language: lang === 'ar' ? 'ar' : 'en-US',
        voice,
        rate: Math.min(2, (lang === 'ar' ? 0.9 : 0.95) * state.rate),
        pitch: 0.95,
        onDone: () => say(i + 1),
        onError: () => say(i + 1), // a sentence the phone can't read is passed over
      });
    };
    say(from);
  });
}

function stopPhone() {
  if (phoneTick) clearInterval(phoneTick);
  phoneTick = null;
  if (state.voice === 'phone') void Speech.stop();
}
function stopSound() {
  stopPhone();
  humanDone = humanFailed = null;
  try {
    player?.pause();
  } catch {
    /* not loaded */
  }
}

// ---------- playing ----------
/** Plays an album from one of its tracks. */
export async function playAlbum(album: QueueAlbum, tracks: Track[], index = 0) {
  set({ album, queue: tracks });
  await load(Math.max(0, Math.min(index, tracks.length - 1)));
}

/** Listens to a chapter (its recording), from the start or from a verse; the chapters after it follow. */
export async function playChapter(lang: string, book: string, chapter: number, ui: string, verse?: number) {
  const cur = current();
  if (kindOf(cur) === 'bible' && cur?.ref?.lang === lang && cur.ref.book === book && cur.ref.chapter === chapter && state.album) {
    if (verse) return playVerse(verse);
    return state.want ? undefined : toggle();
  }
  set({ album: { id: `bible:${lang}`, title: translate(ui as Lang, 'plBible'), by: '', lang, ui, kind: 'bible' }, queue: [chapterTrack(lang, ui, book, chapter, 1)] });
  await load(0);
  if (verse && verse > 1) await playVerse(verse);
}

/** Listens to an Agpeya hour's recording (hours: the day's hours in order, with their titles). */
export async function playAgpeya(lang: string, ui: string, hours: { id: string; title: string }[], index: number) {
  const tracks: Track[] = hours.map((h, i) => ({ n: i + 1, kind: 'agpeya', title: h.title, url: '', d: null, by: '', ref: { lang, hour: h.id } }));
  set({ album: { id: `agpeya:${lang}`, title: translate(ui as Lang, 'agpeya'), by: '', lang, ui, kind: 'agpeya' }, queue: tracks });
  await load(index);
}

/** Reads a text aloud (stopping whatever was playing): id is how its caller knows it (lib/readAloud.ts). */
export async function playText(id: string, title: string, text: string, lang: Lang, ui: string) {
  const say = sentences(text);
  if (!say.length) return;
  const track: Track = { n: 1, kind: 'speech', title, url: '', d: null, by: '', say, sayLang: lang, sayId: id };
  set({ album: { id: `speech:${id}`, title: translate(ui as Lang, 'plReadAloud'), by: '', lang, ui, kind: 'speech' }, queue: [track] });
  await load(0);
}

export function pause() {
  run++; // a sentence being read, or a recording being looked up, stops here
  stopSound();
  set({ playing: false, want: false, buffering: false });
  scheduleSave();
}
export async function toggle() {
  if (!state.album) return;
  if (state.want) return pause();
  const t = current();
  if (!t) return;
  retries = 0;
  if (kindOf(t) === 'speech') return load(state.index, state.position, { quiet: true });
  const p = await ensure();
  if (loadedUrl !== t.url || state.error) return load(state.index, state.position);
  claimAudio('media', pause);
  showMini();
  set({ want: true, error: null });
  lastMove = Date.now();
  watch();
  p.play();
}
/** After "can't play": the same place, once more. */
export function retry() {
  retries = 0;
  loadedUrl = '';
  return load(state.index, state.position);
}

// ---------- the mini player's size ----------
const setMini = (mini: MiniMode) => {
  if (state.mini === mini) return;
  set({ mini });
  void AsyncStorage.setItem(MINI_KEY, mini).catch(() => undefined);
};
/** Something starts playing: a closed mini player comes back (a small one stays small). */
const showMini = () => {
  if (state.mini === 'hidden') setMini('full');
};
/** The mini player as a small bubble (the album's art and play / pause). */
export const minimizePlayer = () => setMini('small');
export const expandPlayer = () => setMini('full');
/** Pauses and hides the mini player; "Carry on listening" stays on Today and Listen. */
export function closePlayer() {
  pause();
  setMini('hidden');
}

// ---------- moving ----------
export async function next() {
  const t = current();
  if (kindOf(t) === 'speech' && t?.say) return state.piece + 1 < t.say.length ? seek(timesOf(t)[state.piece + 1]) : finish();
  if (state.index < state.queue.length - 1 || (await extend())) return load(state.index + 1);
}
export async function previous() {
  const t = current();
  if (kindOf(t) === 'speech' && t?.say) {
    const times = timesOf(t);
    // a sentence just begun: the one before; further in: this one again
    return seek(times[state.position - times[state.piece] > 2.5 ? state.piece : Math.max(0, state.piece - 1)]);
  }
  if (state.position > 5) return seek(0);
  if (state.index > 0) return load(state.index - 1);
  if (kindOf(t) === 'bible' && t?.ref?.book && t.ref.chapter) {
    const pv = chapterStep(getBooks(), t.ref.book, t.ref.chapter, -1);
    if (!pv) return seek(0);
    set({ queue: [chapterTrack(t.ref.lang, state.album?.ui || 'en', pv.book, pv.chapter, t.n - 1), ...state.queue], index: state.index + 1 });
    return load(0);
  }
  return seek(0);
}
export async function seek(seconds: number) {
  const t = current();
  if (!t) return;
  const to = Math.max(0, Math.min(seconds, state.duration || seconds));
  if (kindOf(t) === 'speech') {
    set({ position: to });
    if (state.want) return load(state.index, to, { quiet: true });
    set({ piece: sentenceAt(timesOf(t), to) });
    return;
  }
  const p = await ensure();
  set({ position: to, at: (t.start || 0) + to });
  lastMove = Date.now();
  if (loadedUrl !== t.url) return load(state.index, to, { play: state.want });
  await p.seekTo((t.start || 0) + to).catch(() => undefined);
}
export const skip = (delta: number) => seek(state.position + delta);

/** The verse being read now (1-based; 0 before the first or when not a chapter), and the word in it. */
export function placeNow(s: PlayerState = state): { verse: number; word: number } {
  const t = s.queue[s.index];
  if (kindOf(t) !== 'bible' || !t?.timing) return { verse: 0, word: -1 };
  return placeIn(t.timing, s.at);
}
/** Plays the chapter from verse n. */
export async function playVerse(n: number) {
  const t = current();
  const at = verseTime(t?.timing, n);
  if (at === null || !t) return;
  if (!state.want) await toggle();
  await seek(Math.max(0, at - (t.start || 0) - 0.05));
}
/** The verse before or after the one being read. */
export function stepVerse(delta: 1 | -1) {
  const t = current();
  const n = t?.timing?.starts?.length || 0;
  if (!n) return skip(delta * 15);
  const v = placeNow().verse;  // a verse just begun: back goes to the one before, else to the start of this one
  const at = verseTime(t?.timing, v) ?? 0;
  const back = delta < 0 && state.at - at < 2 ? v - 1 : v;
  const to = delta > 0 ? v + 1 : back;
  if (to > n) return next();
  return playVerse(Math.max(1, to));
}

export function setRate(rate: number) {
  set({ rate });
  void AsyncStorage.setItem(RATE_KEY, String(rate)).catch(() => undefined);
  try {
    player?.setPlaybackRate(rate, 'high');
  } catch {
    /* applied at the next track */
  }
  // the phone's voice takes the speed from the next sentence; start this one again at it
  if (state.voice === 'phone' && state.want) void load(state.index, state.position, { quiet: true });
}
/** Sleep timer: stop after some minutes, or at the end of this track. */
export function setSleep(s: Sleep | { kind: 'minutes'; minutes: number }) {
  if (sleepTimer) clearTimeout(sleepTimer);
  if (sleepTick) clearInterval(sleepTick);
  sleepTimer = null;
  sleepTick = null;
  if (s.kind === 'minutes') {
    const at = Date.now() + s.minutes * 60000;
    sleepTimer = setTimeout(() => {
      pause();
      if (sleepTick) clearInterval(sleepTick);
      set({ sleep: { kind: 'off' }, sleepLeft: 0 });
    }, s.minutes * 60000);
    sleepTick = setInterval(() => set({ sleepLeft: Math.max(1, Math.ceil((at - Date.now()) / 60000)) }), 15000);
    set({ sleep: { kind: 'at', at, minutes: s.minutes }, sleepLeft: s.minutes });
    return;
  }
  set({ sleep: s, sleepLeft: 0 });
}
export function stop() {
  pause();
  try {
    player?.clearLockScreenControls();
  } catch {
    /* none */
  }
  loadedUrl = '';
  set({ album: null, queue: [], index: 0, position: 0, duration: 0, at: 0, error: null, piece: 0, voice: null });
  void AsyncStorage.removeItem(RESUME_KEY).catch(() => undefined);
}

/**
 * The titles in the app's language: the queue keeps its tracks and place, with the album's and the tracks' titles
 * read again in that language (one language on screen, never mixed).
 */
export async function relabel(ui: string): Promise<void> {
  const a = state.album;
  if (!a || a.ui === ui) return;
  const kind = a.kind || 'media';
  if (kind === 'bible') {
    set({ album: { ...a, ui, title: translate(ui as Lang, 'plBible') }, queue: state.queue.map((q) => (q.ref?.book && q.ref.chapter ? { ...q, title: chapterTitle(ui, q.ref.book, q.ref.chapter) } : q)) });
  } else if (kind === 'agpeya') {
    const list = await getJSON<{ id: string; title: string }[]>(`agpeya/${ui}.json`).catch(() => null);
    if (state.album?.id !== a.id) return;
    const byId = new Map((list || []).map((h) => [h.id, h.title]));
    set({ album: { ...a, ui, title: translate(ui as Lang, 'agpeya') }, queue: state.queue.map((q) => ({ ...q, title: byId.get(q.ref?.hour || '') || q.title })) });
  } else if (kind === 'speech') {
    set({ album: { ...a, ui, title: translate(ui as Lang, 'plReadAloud') } });
  } else {
    const data = await getJSON<MediaAlbum>(`media/${ui}/${enc(a.id)}.json`).catch(() => null);
    if (!data || state.album?.id !== a.id) return;
    const byUrl = new Map(data.tracks.map((x) => [x.url, x]));
    const queue = state.queue.map((q) => {
      const x = byUrl.get(q.url);
      return x ? { ...q, title: x.title, by: x.by } : q;
    });
    set({ album: { ...a, title: data.title, by: data.by, ui }, queue });
  }
  const t = current();
  try {
    if (t && state.playing) player?.updateLockScreenMetadata({ title: t.title, artist: t.by || state.album?.by, albumTitle: state.album?.title });
  } catch {
    /* lock screen controls are optional */
  }
  scheduleSave();
}

/** What was playing last time (for "carry on listening"), without starting it. */
export async function loadResume(): Promise<void> {
  if (state.album) return;
  try {
    const rate = Number(await AsyncStorage.getItem(RATE_KEY).catch(() => null)) || 0;
    if (RATES.includes(rate as (typeof RATES)[number])) set({ rate });
    const raw = await AsyncStorage.getItem(RESUME_KEY);
    if (!raw) return;
    const r = JSON.parse(raw) as { album: QueueAlbum; queue: Track[]; index: number; position: number; rate?: number };
    const mini = await AsyncStorage.getItem(MINI_KEY).catch(() => null);
    if (r && r.album && Array.isArray(r.queue) && r.queue[r.index]) {
      const t = r.queue[r.index];
      set({ album: r.album, queue: r.queue, index: r.index, position: r.position || 0, at: (t.start || 0) + (r.position || 0), duration: t.end && t.start != null ? t.end - t.start : t.d || 0, rate: rate || r.rate || 1, mini: mini === 'small' || mini === 'hidden' ? mini : 'full' });
    }
  } catch {
    /* nothing to carry on */
  }
}

/** 0:42 / 1:02:05 */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** For the tests: everything back to nothing playing. */
export function resetPlayerForTests() {
  run++;
  stopSound();
  if (watchdog) clearInterval(watchdog);
  watchdog = null;
  player = null;
  loadedUrl = '';
  modeSet = false;
  retries = 0;
  lastMove = 0;
  lastPos = -1;
  finishing = false;
  last = null;
  state = { ...blank };
}
