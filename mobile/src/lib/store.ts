// Everything the reader keeps: preferences, bookmarks / highlights / notes, the reading plan, history and profile.
// Saved on the phone (AsyncStorage) and, when signed in, synced to the account (lib/auth.ts).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { Appearance } from 'react-native';
import { useSyncExternalStore } from 'react';

import * as auth from './auth';
import { iso } from './plans';
import type { BaseTheme, HighlightColor } from './theme';
import type { Lang } from './types';

export interface Prefs {
  uiLang: Lang;
  readLang: Lang;
  /** the theme, as the first versions knew them: a newer theme (palette) keeps its light or dark one here for older copies of the app */
  theme: BaseTheme | 'system';
  /** a theme beyond the first three, by name (lib/theme.ts); '' = theme says. Set both with chooseTheme (lib/look.ts). */
  palette: string;
  /** the reader's own text and page colours for reading ('' = the theme's) */
  readText: string;
  readBg: string;
  /** the reading pages' font, margins and paper (lib/look.ts: FontId, MarginId, PaperPref) */
  readFont: string;
  readMargin: string;
  readPaper: string;
  /** this phone has been through the one move from the white page to the parchment (moveToParchment) */
  parchmentOnce: boolean;
  /** font size for app controls and pages outside the Bible reader */
  uiFontScale: number;
  /** the first-run language and font choices have been saved */
  setupComplete: boolean;
  fontScale: number;
  verseNumbers: boolean;
  author: string;
  exLang: Lang;
  cardStyle: number;
  /** the Bible read in the reader: '' = Arabic or English (readLang), else a translation code (lib/translations.ts) */
  version: string;
  /** a second version shown under each verse in the reader: '' = none */
  parallel: string;
  /** line height of the reader's text (1 = the default) */
  lineSpacing: number;
  /** keep the screen on while the reader or the Agpeya is open */
  keepAwake: boolean;
  /** one language for the whole app: choosing the reading language sets the app's and the explanations' too */
  sameLang: boolean;
  /** how the Bible Helper answers: plain words, the usual answer, or a fuller study */
  answerStyle: 'simple' | 'normal' | 'deep';
  /** the reader's preferred church (My Church): a preference only, it never grants any role (Task1 §12) */
  churchId: string;
  /** people this reader blocked (uid → their name when blocked): their posts and comments are not shown (App Store 1.2) */
  blocked: Record<string, string>;
  /** the owner's announcement this reader closed */
  announcementSeen?: string;
}

export interface Mark {
  bm?: boolean;
  hl?: HighlightColor | null;
  note?: string | null;
  t: number;
}

export interface Plan {
  id: string | null;
  start: string | null; // YYYY-MM-DD
  done: Record<string, true>;
  read: Record<string, true>;
}

export interface History {
  last: { book: string; chapter: number };
  chapters: { book: string; chapter: number; t: number }[];
  readings: { date: string; t: number }[];
  read: Record<string, number>; // "Gen:1" -> time first read to the end
  /** "2026-10-22" -> chapters read to the end that day (and the day's readings), for the reading streak */
  days?: Record<string, number>;
}

export interface Profile {
  name: string;
  joined: number;
}

export interface AppState {
  ready: boolean;
  prefs: Prefs;
  marks: Record<string, Mark>; // "Gen:1:1"
  plan: Plan;
  history: History;
  profile: Profile;
  session: auth.Session | null;
  syncedAt: number | null;
  /** A verse to show in the reader (set by search, readings, saved verses…); not saved. */
  focus: { book: string; chapter: number; verse: number | null; t: number; quiet?: boolean } | null;
}

const deviceLang = (): Lang => {
  try {
    return getLocales()[0]?.languageCode === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
};

const initial = (): AppState => {
  const lang = deviceLang();
  return {
    ready: false,
    prefs: { uiLang: lang, readLang: lang, theme: 'classic', palette: '', readText: '', readBg: '', readFont: 'book', readMargin: 'normal', readPaper: 'auto', parchmentOnce: false, uiFontScale: 1.15, setupComplete: false, fontScale: 1, verseNumbers: true, author: 'malaty', exLang: lang, cardStyle: 0, version: '', parallel: '', lineSpacing: 1, keepAwake: true, sameLang: true, answerStyle: 'normal', churchId: '', blocked: {} },
    marks: {},
    plan: { id: null, start: null, done: {}, read: {} },
    history: { last: { book: 'Gen', chapter: 1 }, chapters: [], readings: [], read: {} },
    profile: { name: '', joined: Date.now() },
    session: null,
    syncedAt: null,
    focus: null,
  };
};

let state: AppState = initial();
const listeners = new Set<() => void>();
const KEYS = ['prefs', 'marks', 'plan', 'history', 'profile'] as const;
type SavedKey = (typeof KEYS)[number];

function emit() {
  for (const l of listeners) l();
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
const dirty = new Set<SavedKey>();

function scheduleSave(keys: SavedKey[]) {
  keys.forEach((k) => dirty.add(k));
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    void flushSaved().catch((error: unknown) => console.error('Saving app settings failed:', error));
  }, 300);
  if (state.session) {
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => void syncUp(), 4000);
  }
}

/** Writes pending local changes now, including when the app is backgrounded. */
export async function flushSaved(): Promise<void> {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  const keys = [...dirty];
  dirty.clear();
  if (keys.length) await AsyncStorage.multiSet(keys.map((k) => [`agape.${k}`, JSON.stringify(state[k])]));
}

/** Saves first-run choices before allowing the main app to open. */
export async function completeSetup(patch: Partial<Prefs>): Promise<void> {
  await flushSaved();
  const prefs = { ...state.prefs, ...patch, setupComplete: true };
  await AsyncStorage.setItem('agape.prefs', JSON.stringify(prefs));
  state = { ...state, prefs };
  emit();
  if (state.session) void syncUp();
}

export function getState(): AppState {
  return state;
}

/** Replaces part of the state; `keys` are the saved parts that changed. */
export function setState(patch: Partial<AppState>, keys: SavedKey[] = []) {
  state = { ...state, ...patch };
  emit();
  if (keys.length) scheduleSave(keys);
}

export function useApp<T>(select: (s: AppState) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => select(state),
    () => select(state),
  );
}

/** Saved values over the defaults. A saved value that is empty (null) or of another type than its default (an older
 *  version's or another device's data) is left out, so the default stays and no screen gets a value it cannot use. */
export function overlay<T extends object>(def: T, saved: unknown): T {
  const out = { ...def } as Record<string, unknown>;
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return out as T;
  for (const [k, v] of Object.entries(saved)) {
    if (v === null || v === undefined) continue;
    const d = (def as Record<string, unknown>)[k];
    if (d !== undefined && d !== null && typeof d !== typeof v) continue;
    out[k] = v;
  }
  return out as T;
}

const showsWhite = (theme: Prefs['theme']) => theme === 'light' || (theme === 'system' && Appearance.getColorScheme() !== 'dark');

/**
 * The classic theme's parchment is the reader's page now (2026-11). A phone left on the plain white page goes to it once:
 * the owner's was, and they could not see the new page at all. Choosing white again afterwards stays, and dark is left alone.
 */
export function moveToParchment(prefs: Prefs): Prefs {
  if (prefs.parchmentOnce) return prefs;
  return { ...prefs, parchmentOnce: true, ...(showsWhite(prefs.theme) && !prefs.palette ? { theme: 'classic' as const } : {}) };
}

export async function loadState(): Promise<void> {
  try {
    const pairs = await AsyncStorage.multiGet(KEYS.map((k) => `agape.${k}`));
    const base = initial();
    const next: AppState = { ...base };
    const hadSavedData = pairs.some(([key, value]) => Boolean(value) && key !== 'agape.prefs');
    let migratedSetup = false;
    let unify = false;
    for (const [k, v] of pairs) {
      if (!v) continue;
      const key = k.replace('agape.', '') as SavedKey;
      try {
        const parsed = JSON.parse(v);
        // settings saved before "one language" existed: the app now follows the language the Bible is read in
        if (key === 'prefs' && parsed && typeof parsed === 'object' && !('sameLang' in parsed)) unify = true;
        const value = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? overlay((base as any)[key] || {}, parsed) : parsed;
        if (key === 'prefs' && value && typeof value === 'object' && 'geminiKey' in value) {
          delete (value as Record<string, unknown>).geminiKey;
          migratedSetup = true;
        }
        if (key === 'prefs' && value && typeof value === 'object' && !Array.isArray(value) && parsed && typeof parsed === 'object' && !Array.isArray(parsed) && !('setupComplete' in parsed)) {
          value.setupComplete = true;
          migratedSetup = true;
        }
        (next as any)[key] = value;
      } catch {
        /* a damaged value: the default is used */
      }
    }
    if (hadSavedData && !next.prefs.setupComplete) {
      next.prefs = { ...next.prefs, setupComplete: true };
      migratedSetup = true;
    }
    if (unify && next.prefs.sameLang) next.prefs = { ...next.prefs, uiLang: next.prefs.readLang, exLang: next.prefs.readLang };
    const savedTheme = next.prefs.theme;
    next.prefs = moveToParchment(next.prefs);
    state = { ...next, session: await auth.restore(), ready: true };
    if (state.prefs.theme !== savedTheme || migratedSetup) scheduleSave(['prefs']);
  } catch {
    state = { ...state, ready: true };
  }
  emit();
  if (state.session) void syncDown();
}

// ---------- marks ----------
export const markKey = (book: string, chapter: number, verse: number) => `${book}:${chapter}:${verse}`;

export function setMark(key: string, patch: Partial<Mark>) {
  const cur = state.marks[key] || { t: Date.now() };
  const m: Mark = { ...cur, ...patch, t: Date.now() };
  const marks = { ...state.marks };
  if (!m.bm && !m.hl && !m.note) delete marks[key];
  else marks[key] = m;
  setState({ marks }, ['marks']);
}

// ---------- prefs ----------
export function setPrefs(patch: Partial<Prefs>) {
  setState({ prefs: { ...state.prefs, ...patch } }, ['prefs']);
}

/** Stops showing a person's posts and comments to this reader. The list syncs with the reader's other settings. */
export function block(uid: string, name: string) {
  if (!uid) return;
  setPrefs({ blocked: { ...state.prefs.blocked, [uid]: (name || '').slice(0, 80) } });
}

export function unblock(uid: string) {
  const blocked = { ...state.prefs.blocked };
  delete blocked[uid];
  setPrefs({ blocked });
}

/** The language the Bible is read in; with one language for the whole app, the menus and explanations follow it. */
export function setReadLang(l: Lang, extra: Partial<Prefs> = {}) {
  setPrefs({ ...extra, readLang: l, ...(state.prefs.sameLang ? { uiLang: l, exLang: l } : {}) });
}

/** One language for the whole app (on: everything takes the reading language) or a language for each. */
export function setSameLang(on: boolean) {
  const l = state.prefs.readLang;
  setPrefs(on ? { sameLang: true, uiLang: l, exLang: l } : { sameLang: false });
}

/** Opens a chapter (and a verse) in the reader; the caller then navigates to the Bible tab. */
export function focusPassage(book: string, chapter: number, verse: number | null = null, quiet = false) {
  const chapters = [{ book, chapter, t: Date.now() }, ...state.history.chapters.filter((c) => !(c.book === book && c.chapter === chapter))].slice(0, 60);
  setState({ focus: { book, chapter, verse, t: Date.now(), quiet }, history: { ...state.history, last: { book, chapter }, chapters } }, ['history']);
}

// ---------- history ----------
export function noteChapterOpened(book: string, chapter: number) {
  const chapters = [{ book, chapter, t: Date.now() }, ...state.history.chapters.filter((c) => !(c.book === book && c.chapter === chapter))].slice(0, 60);
  setState({ history: { ...state.history, last: { book, chapter }, chapters } }, ['history']);
}
// a chapter or a day's readings counts once a day towards the streak
const countedToday = new Set<string>();
function countDay(what: string, h: History): History {
  const day = iso(new Date());
  if (countedToday.has(day + what)) return h;
  countedToday.add(day + what);
  const days = { ...(h.days || {}) };
  days[day] = (days[day] || 0) + 1;
  // keep a year and a bit
  const keep = Object.keys(days).sort().slice(-400);
  return { ...h, days: Object.fromEntries(keep.map((k) => [k, days[k]])) };
}

export function noteChapterRead(book: string, chapter: number) {
  const key = `${book}:${chapter}`;
  const counted = countDay(key, state.history);
  const history = counted.read[key] ? counted : { ...counted, read: { ...counted.read, [key]: Date.now() } };
  const plan = state.plan.id && !state.plan.read[key] ? { ...state.plan, read: { ...state.plan.read, [key]: true as const } } : state.plan;
  if (history !== state.history || plan !== state.plan) setState({ history, plan }, ['history', 'plan']);
}
export function noteReadingsOpened(date: string) {
  const readings = [{ date, t: Date.now() }, ...state.history.readings.filter((r) => r.date !== date)].slice(0, 60);
  setState({ history: countDay('readings', { ...state.history, readings }) }, ['history']);
}

// ---------- plan ----------
export function setPlan(plan: Plan) {
  setState({ plan }, ['plan']);
}

// ---------- profile & account ----------
export function setProfile(patch: Partial<Profile>) {
  setState({ profile: { ...state.profile, ...patch } }, ['profile']);
}

type CloudData = Pick<AppState, 'prefs' | 'marks' | 'plan' | 'history' | 'profile'>;
function withoutLegacyGeminiKey(prefs: Prefs): Prefs {
  const clean = { ...prefs } as Prefs & { geminiKey?: string };
  delete clean.geminiKey;
  return clean;
}
const cloudData = (): CloudData => ({ prefs: withoutLegacyGeminiKey(state.prefs), marks: state.marks, plan: state.plan, history: state.history, profile: state.profile });

/** Two devices' reading days: each day's larger count. */
export function mergeDays(a: Record<string, number> | undefined, b: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = { ...(a || {}) };
  for (const [k, v] of Object.entries(b || {})) out[k] = Math.max(out[k] || 0, v);
  return out;
}

/** Merges what the account holds with what this phone holds (newest mark wins; reading progress is joined). */
function merge(remote: Partial<CloudData>) {
  const marks = { ...(remote.marks || {}) };
  for (const [k, m] of Object.entries(state.marks)) if (!marks[k] || marks[k].t < m.t) marks[k] = m;
  const rp = remote.plan;
  const plan = rp && rp.id && (!state.plan.id || rp.id === state.plan.id)
    ? { ...rp, done: { ...rp.done, ...state.plan.done }, read: { ...rp.read, ...state.plan.read } }
    : state.plan;
  const rh = remote.history;
  const history = rh
    ? {
        last: state.history.chapters[0] && rh.chapters?.[0] && rh.chapters[0].t > state.history.chapters[0].t ? rh.last : state.history.last,
        chapters: [...state.history.chapters, ...(rh.chapters || [])].sort((a, b) => b.t - a.t).filter((c, i, a) => a.findIndex((x) => x.book === c.book && x.chapter === c.chapter) === i).slice(0, 60),
        readings: [...state.history.readings, ...(rh.readings || [])].sort((a, b) => b.t - a.t).filter((r, i, a) => a.findIndex((x) => x.date === r.date) === i).slice(0, 60),
        read: { ...(rh.read || {}), ...state.history.read },
        days: mergeDays(rh.days, state.history.days),
      }
    : state.history;
  // (an account last saved before the move to the parchment cannot bring the white page back)
  const account = remote.prefs && !remote.prefs.parchmentOnce && showsWhite(remote.prefs.theme) ? { ...remote.prefs, theme: undefined } : remote.prefs;
  const prefs = withoutLegacyGeminiKey(account ? { ...overlay(state.prefs, account), parchmentOnce: true } : state.prefs);
  const profile = remote.profile ? { ...overlay(state.profile, remote.profile), name: state.profile.name || remote.profile.name || '' } : state.profile;
  setState({ marks, plan, history, prefs, profile }, ['marks', 'plan', 'history', 'prefs', 'profile']);
}

export async function syncDown(): Promise<void> {
  const s = state.session && (await auth.fresh(state.session));
  if (!s) return setState({ session: null });
  if (s !== state.session) setState({ session: s });
  try {
    const doc = await auth.pull<CloudData>(s);
    if (doc) merge(doc.data);
    await auth.push(s, cloudData());
    setState({ syncedAt: Date.now() });
  } catch {
    /* offline: synced next time */
  }
}

export async function syncUp(): Promise<void> {
  const s = state.session && (await auth.fresh(state.session));
  if (!s) return;
  try {
    await auth.push(s, cloudData());
    setState({ syncedAt: Date.now() });
  } catch {
    /* offline: synced next time */
  }
}

export async function signedIn(s: auth.Session) {
  setState({ session: s });
  if (!state.profile.name) setProfile({ name: s.name });
  await syncDown();
}

export async function signOut() {
  // this phone stops getting the account's notifications (lib/push.ts; loaded here, as it reads this store)
  await import('./push').then((p) => p.turnOffPush()).catch(() => undefined);
  await auth.signOut(state.session);
  setState({ session: null, syncedAt: null });
}
