// The Bible Helper's open conversation, shared by the Ask tab and the helper over any page (components/AskView.tsx),
// and saved on this phone as it is written (lib/chats.ts). Closing the helper, even in the middle of an answer, never
// loses it: the answer keeps coming and the conversation is there again the next time the helper opens, also after
// the app is closed. A new conversation starts only when the reader asks for one (New chat); an answer still being
// written then finishes in its own conversation.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { ask, type AnswerStyle, type HelperSource, type HelperStep } from '../engine';
import { chatsReady, findChat, newChatId, saveChat, type ChatMsg } from './chats';
import type { Lang } from './types';

export interface Msg {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  sources?: HelperSource[];
  error?: boolean;
  pending?: boolean;
  stopped?: boolean;
  /** the connection was lost for good before the answer was finished (the words that came stay) */
  cut?: boolean;
  /** what the helper is doing before its words come */
  step?: HelperStep;
  /** questions the reader may ask next */
  next?: string[];
  /** an answer written now, still being typed out on screen (not kept: a saved answer shows whole) */
  fresh?: boolean;
}
export interface ChatSession {
  chatId: string;
  msgs: Msg[];
  /** an answer is being written in this conversation */
  busy: boolean;
}

const OPEN_KEY = 'agape.chat.open';
let nextId = 1;
let state: ChatSession = { chatId: newChatId(), msgs: [], busy: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
// answers being written, by conversation: what stops them, and the messages of a conversation no longer open
const writing = new Map<string, { ctrl: AbortController; botId: number }>();
const away = new Map<string, Msg[]>();

const fromSaved = (m: ChatMsg): Msg => ({ id: nextId++, role: m.role, text: m.text, sources: m.sources, error: m.error, stopped: m.stopped, next: m.next });
// (an answer not finished when the app closes is kept as stopped)
const toSaved = (msgs: Msg[]): ChatMsg[] =>
  msgs.filter((m) => m.text.trim()).map((m) => ({ role: m.role, text: m.text, sources: m.sources, error: m.error, stopped: m.stopped || m.pending || m.cut || undefined, next: m.next }));

function show(patch: Partial<ChatSession>) {
  state = { ...state, ...patch };
  state.busy = writing.has(state.chatId);
  emit();
}

// saved at most every second and a half while the words come, at once when something is finished
const dirty = new Map<string, Msg[]>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
function flush() {
  saveTimer = null;
  for (const [id, msgs] of dirty) saveChat({ id, t: Date.now(), title: '', msgs: toSaved(msgs) });
  dirty.clear();
}
function save(chatId: string, msgs: Msg[], now: boolean) {
  dirty.set(chatId, msgs);
  if (now) {
    if (saveTimer) clearTimeout(saveTimer);
    flush();
  } else if (!saveTimer) saveTimer = setTimeout(flush, 1500);
}
const rememberOpen = (id: string) => void AsyncStorage.setItem(OPEN_KEY, id).catch(() => undefined);

/** Changes the messages of a conversation, open or not. */
function update(chatId: string, change: (msgs: Msg[]) => Msg[], now = false) {
  if (state.chatId === chatId) {
    const msgs = change(state.msgs);
    show({ msgs });
    save(chatId, msgs, now);
  } else {
    const msgs = change(away.get(chatId) || []);
    away.set(chatId, msgs);
    save(chatId, msgs, now);
  }
}

// the conversation that was open last time, opened again when the helper is first shown
let restored: Promise<void> | null = null;
function restore(): Promise<void> {
  restored =
    restored ||
    (async () => {
      try {
        const id = await AsyncStorage.getItem(OPEN_KEY);
        await chatsReady();
        const saved = id ? findChat(id) : null;
        // (unless the reader already began another one)
        if (saved && !state.msgs.length) show({ chatId: saved.id, msgs: saved.msgs.map(fromSaved) });
      } catch {
        /* nothing saved */
      }
    })();
  return restored;
}

const subscribe = (l: () => void) => {
  void restore();
  listeners.add(l);
  return () => listeners.delete(l);
};
export function useChatSession(): ChatSession {
  return useSyncExternalStore(subscribe, () => state, () => state);
}
export const getChatSession = () => state;

/** Leaves the open conversation (an answer still being written there carries on in it). */
function leave() {
  if (writing.has(state.chatId)) away.set(state.chatId, state.msgs);
  if (saveTimer) flush();
}
/** A new, empty conversation (only when the reader asks for one). */
export function newChat() {
  leave();
  show({ chatId: newChatId(), msgs: [] });
  rememberOpen(state.chatId);
}
/** Opens a saved conversation (from the list), with an answer still being written there if there is one. */
export function openChat(id: string) {
  if (id === state.chatId) return;
  const live = away.get(id);
  const saved = findChat(id);
  if (!live && !saved) return;
  leave();
  away.delete(id);
  show({ chatId: id, msgs: live || saved!.msgs.map(fromSaved) });
  rememberOpen(id);
}

/** Stops the answer being written in the open conversation; its words so far stay. */
export function stopAnswer() {
  const w = writing.get(state.chatId);
  if (!w) return;
  w.ctrl.abort();
  writing.delete(state.chatId);
  update(state.chatId, (m) => m.map((x) => (x.id === w.botId ? { ...x, pending: false, stopped: true, step: undefined, fresh: false } : x)), true);
}

/** The answer has been typed out on screen to its end. */
export function markTyped(id: number) {
  if (state.msgs.some((m) => m.id === id && m.fresh)) show({ msgs: state.msgs.map((m) => (m.id === id ? { ...m, fresh: false } : m)) });
}

export interface AskOptions {
  question: string;
  book?: string;
  chapter?: number;
  verse?: number | null;
  lang?: Lang;
  author?: string;
  geminiKey?: string;
  /** false: the reader did not allow the helper server (the phone answers by itself) */
  server: boolean;
  page?: { title: string; text?: string };
  style?: AnswerStyle;
}

/** Asks a question in the open conversation and writes the answer into it as it comes. */
export async function sendQuestion(o: AskOptions): Promise<void> {
  const q = o.question.trim();
  const chatId = state.chatId;
  if (!q || writing.has(chatId)) return;
  const user: Msg = { id: nextId++, role: 'user', text: q };
  const bot: Msg = { id: nextId++, role: 'assistant', text: '', pending: true, step: 'search', fresh: true };
  // the same question again, still waiting for its answer (the app closed before it came): answered in its place
  const lastMsg = state.msgs[state.msgs.length - 1];
  const again = Boolean(lastMsg && lastMsg.role === 'user' && lastMsg.text === q);
  const before = again ? state.msgs.slice(0, -1) : state.msgs;
  const history = before.filter((m) => !m.error && !m.pending && m.text.trim()).slice(-8).map((m) => ({ role: m.role, content: m.text }));
  const ctrl = new AbortController();
  writing.set(chatId, { ctrl, botId: bot.id });
  update(chatId, (m) => (again ? [...m, bot] : [...m, user, bot]), true);
  rememberOpen(chatId);
  const patch = (p: Partial<Msg>, now = false) => update(chatId, (m) => m.map((x) => (x.id === bot.id ? { ...x, ...p } : x)), now);
  let done: Partial<Msg>;
  try {
    const r = await ask(
      {
        question: q,
        book: o.book,
        chapter: o.chapter,
        verse: o.verse ?? null,
        lang: o.lang,
        author: o.author,
        history,
        geminiKey: o.geminiKey,
        server: o.server,
        page: o.page,
        style: o.style,
        signal: ctrl.signal,
        onStatus: (step) => {
          if (!ctrl.signal.aborted) patch({ step });
        },
      },
      (text) => {
        if (!ctrl.signal.aborted) patch({ text, step: undefined });
      },
    );
    done = { text: r.text, sources: r.sources, next: r.next, pending: false, step: undefined, cut: r.cut || undefined };
  } catch (e) {
    done = { text: e instanceof Error ? e.message : String(e), error: true, pending: false, step: undefined, fresh: false };
  }
  if (ctrl.signal.aborted) return; // stopped: the words so far stay as they are
  writing.delete(chatId);
  patch(done, true);
  if (state.chatId === chatId) show({});
  else if (!writing.has(chatId)) away.delete(chatId);
}
