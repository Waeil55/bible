// The app's one media player (hymns and sermons): a queue played through an album, on the lock screen and in the
// background, with speed, ±15 s, a sleep timer and "carry on where I stopped". Chapter listening (lib/audio.ts) has
// its own player; whichever starts makes the other stop (claimAudio).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from 'expo-audio';
import { useSyncExternalStore } from 'react';

import { enc, getJSON } from './api';
import type { MediaAlbum } from './types';

export interface Track {
  n: number;
  title: string;
  url: string;
  d: number | null;
  by: string;
}
export interface QueueAlbum {
  id: string;
  title: string;
  by: string;
  lang: string;
  /** the language of the titles (the app's language when they were read) */
  ui?: string;
}
export type Sleep = { kind: 'off' } | { kind: 'at'; at: number; minutes: number } | { kind: 'end' };

export interface PlayerState {
  album: QueueAlbum | null;
  queue: Track[];
  index: number;
  playing: boolean;
  buffering: boolean;
  position: number;
  duration: number;
  rate: number;
  sleep: Sleep;
  /** minutes left on the sleep timer (kept up to date here, so screens never read the clock) */
  sleepLeft: number;
  error: string | null;
  /** the mini player above the tab bar: in full, small (a bubble), or closed (paused and hidden until something plays) */
  mini: MiniMode;
}
export type MiniMode = 'full' | 'small' | 'hidden';

const RATES = [0.75, 1, 1.25, 1.5, 2] as const;
export const PLAYBACK_RATES: readonly number[] = RATES;
const RESUME_KEY = 'agape.player';
const MINI_KEY = 'agape.player.mini';

let state: PlayerState = { album: null, queue: [], index: 0, playing: false, buffering: false, position: 0, duration: 0, rate: 1, sleep: { kind: 'off' }, sleepLeft: 0, error: null, mini: 'full' };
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

// ---------- one sound at a time ----------
type Owner = 'media' | 'chapter' | 'voice';
const stoppers = new Map<Owner, () => void>();
/** The owner starts playing: every other owner stops. */
export function claimAudio(owner: Owner, stop: () => void) {
  stoppers.set(owner, stop);
  for (const [o, s] of stoppers) if (o !== owner) s();
}

// ---------- the player ----------
let player: AudioPlayer | null = null;
let modeSet = false;
let sleepTimer: ReturnType<typeof setTimeout> | null = null;
let sleepTick: ReturnType<typeof setInterval> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

async function ensure(): Promise<AudioPlayer> {
  if (!modeSet) {
    modeSet = true;
    await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }).catch(() => undefined);
  }
  if (!player) {
    player = createAudioPlayer(null, { updateInterval: 500 });
    player.addListener('playbackStatusUpdate', onStatus);
  }
  return player;
}

function onStatus(s: AudioStatus) {
  const patch: Partial<PlayerState> = { playing: s.playing, buffering: s.isBuffering, position: s.currentTime || 0, duration: s.duration || state.queue[state.index]?.d || 0 };
  set(patch);
  if (s.didJustFinish) {
    if (state.sleep.kind === 'end') {
      setSleep({ kind: 'off' });
      return;
    }
    if (state.index < state.queue.length - 1) void playIndex(state.index + 1);
    else set({ playing: false, position: 0 });
  }
  scheduleSave();
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    if (!state.album) return;
    void AsyncStorage.setItem(RESUME_KEY, JSON.stringify({ album: state.album, queue: state.queue, index: state.index, position: Math.floor(state.position), rate: state.rate })).catch(() => undefined);
  }, 3000);
}

async function playIndex(i: number, at = 0) {
  const p = await ensure();
  const t = state.queue[i];
  if (!t) return;
  claimAudio('media', pause);
  showMini();
  set({ index: i, position: at, duration: t.d || 0, error: null, buffering: true });
  try {
    p.replace({ uri: t.url });
    if (at > 0) await p.seekTo(at).catch(() => undefined);
    p.setPlaybackRate(state.rate);
    p.play();
    try {
      p.setActiveForLockScreen(true, { title: t.title, artist: t.by || state.album?.by || 'Agape Bible', albumTitle: state.album?.title }, { showSeekBackward: true, showSeekForward: true });
    } catch {
      /* lock screen controls are optional */
    }
  } catch (e) {
    set({ error: e instanceof Error ? e.message : String(e), playing: false, buffering: false });
  }
}

/**
 * The titles in the app's language: the queue keeps its tracks and place, with the album's and the tracks' titles
 * read again in that language (one language on screen, never mixed).
 */
export async function relabel(ui: string): Promise<void> {
  const a = state.album;
  if (!a || a.ui === ui) return;
  const data = await getJSON<MediaAlbum>(`media/${ui}/${enc(a.id)}.json`).catch(() => null);
  if (!data || state.album?.id !== a.id) return;
  const byUrl = new Map(data.tracks.map((x) => [x.url, x]));
  const queue = state.queue.map((q) => {
    const x = byUrl.get(q.url);
    return x ? { ...q, title: x.title, by: x.by } : q;
  });
  set({ album: { ...a, title: data.title, by: data.by, ui }, queue });
  const t = queue[state.index];
  try {
    if (t && state.playing) player?.updateLockScreenMetadata({ title: t.title, artist: t.by || data.by, albumTitle: data.title });
  } catch {
    /* lock screen controls are optional */
  }
  scheduleSave();
}

/** Plays an album from one of its tracks. */
export async function playAlbum(album: QueueAlbum, tracks: Track[], index = 0) {
  set({ album, queue: tracks });
  await playIndex(Math.max(0, Math.min(index, tracks.length - 1)));
}
export function pause() {
  try {
    player?.pause();
  } catch {
    /* not loaded */
  }
  set({ playing: false });
}
export async function toggle() {
  if (!state.album) return;
  if (state.playing) return pause();
  const p = await ensure();
  claimAudio('media', pause);
  showMini();
  if (!p.isLoaded) return playIndex(state.index, state.position);
  p.play();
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
export const next = () => (state.index < state.queue.length - 1 ? playIndex(state.index + 1) : undefined);
export const previous = () => (state.position > 5 || state.index === 0 ? seek(0) : playIndex(state.index - 1));
export async function seek(seconds: number) {
  const p = await ensure();
  const to = Math.max(0, Math.min(seconds, state.duration || seconds));
  set({ position: to });
  await p.seekTo(to).catch(() => undefined);
}
export const skip = (delta: number) => seek(state.position + delta);
export function setRate(rate: number) {
  set({ rate });
  try {
    player?.setPlaybackRate(rate);
  } catch {
    /* applied at the next track */
  }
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
  set({ album: null, queue: [], index: 0, position: 0, duration: 0 });
  void AsyncStorage.removeItem(RESUME_KEY).catch(() => undefined);
}

/** What was playing last time (for "carry on listening"), without starting it. */
export async function loadResume(): Promise<void> {
  if (state.album) return;
  try {
    const raw = await AsyncStorage.getItem(RESUME_KEY);
    if (!raw) return;
    const r = JSON.parse(raw) as { album: QueueAlbum; queue: Track[]; index: number; position: number; rate?: number };
    const mini = await AsyncStorage.getItem(MINI_KEY).catch(() => null);
    if (r && r.album && Array.isArray(r.queue) && r.queue[r.index]) set({ album: r.album, queue: r.queue, index: r.index, position: r.position || 0, duration: r.queue[r.index].d || 0, rate: r.rate || 1, mini: mini === 'small' || mini === 'hidden' ? mini : 'full' });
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
