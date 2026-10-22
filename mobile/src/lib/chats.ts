// The Bible Helper's conversations, kept on this phone only (never sent anywhere): the latest 50 (pinned ones are
// never dropped), each with its last 40 messages, newest first. lib/chatSession.ts saves the open conversation as it
// is written.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import type { HelperSource } from '../engine';

export interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
  sources?: HelperSource[];
  error?: boolean;
  /** the answer was stopped, or the app closed before it was finished */
  stopped?: boolean;
  /** questions the reader may ask next */
  next?: string[];
}
export interface Chat {
  id: string;
  title: string;
  t: number;
  msgs: ChatMsg[];
  pinned?: boolean;
}

const KEY = 'agape.chats';
export const MAX_CHATS = 50;
export const MAX_MSGS = 40;

let chats: Chat[] = [];
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  // the saved conversations are read when a screen first shows them
  void chatsReady();
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The title of a conversation: its first question, on one line, not too long. */
export function chatTitle(msgs: ChatMsg[]): string {
  const q = msgs.find((m) => m.role === 'user')?.text || '';
  const one = q.replace(/\s+/g, ' ').trim();
  return one.length > 70 ? one.slice(0, 69).trimEnd() + '…' : one;
}

/** Pinned conversations first, then the newest. */
const order = (a: Chat, b: Chat) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.t - a.t;

/** The list after saving one conversation: newest first (pinned ones on top), capped, empty ones dropped. */
export function withChat(list: Chat[], chat: Chat): Chat[] {
  const msgs = chat.msgs.filter((m) => m.text.trim()).slice(-MAX_MSGS);
  const before = list.find((c) => c.id === chat.id);
  const rest = list.filter((c) => c.id !== chat.id);
  if (!msgs.some((m) => m.role === 'user')) return rest;
  const pinned = chat.pinned ?? before?.pinned;
  return [{ ...chat, msgs, title: chatTitle(msgs), ...(pinned ? { pinned: true } : { pinned: undefined }) }, ...rest].sort(order).slice(0, MAX_CHATS);
}

/** The saved conversations, read from the phone once. */
export function chatsReady(): Promise<void> {
  loading =
    loading ||
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        const parsed = raw ? (JSON.parse(raw) as Chat[]) : [];
        const saved = Array.isArray(parsed) ? parsed.filter((c) => c && typeof c.id === 'string' && Array.isArray(c.msgs)) : [];
        // (anything saved while this was being read is kept too)
        chats = [...chats, ...saved.filter((c) => !chats.some((x) => x.id === c.id))].sort(order);
      } catch {
        /* nothing saved, or unreadable */
      }
      emit();
    })();
  return loading;
}
const persist = () => void AsyncStorage.setItem(KEY, JSON.stringify(chats)).catch(() => undefined);

export const findChat = (id: string): Chat | null => chats.find((c) => c.id === id) || null;
export function saveChat(chat: Chat) {
  chats = withChat(chats, chat);
  persist();
  emit();
}
export function deleteChat(id: string) {
  chats = chats.filter((c) => c.id !== id);
  persist();
  emit();
}
export function deleteAllChats() {
  chats = [];
  persist();
  emit();
}
export function setPinned(id: string, pinned: boolean) {
  chats = chats.map((c) => (c.id === id ? { ...c, pinned: pinned || undefined } : c)).sort(order);
  persist();
  emit();
}

/** A conversation as plain text, to share or keep. */
export function chatText(chat: Pick<Chat, 'msgs'>, names: { you: string; helper: string }): string {
  return chat.msgs.map((m) => `${m.role === 'user' ? names.you : names.helper}:\n${m.text.split('**').join('')}`).join('\n\n');
}

/** The conversations whose title or words contain all the words looked for (any case; Arabic letter forms alike). */
export function searchChats(list: Chat[], query: string): Chat[] {
  const norm = (s: string) => s.toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((c) => {
    const all = norm(c.title + ' ' + c.msgs.map((m) => m.text).join(' '));
    return words.every((w) => all.includes(w));
  });
}

export function useChats(): Chat[] {
  return useSyncExternalStore(subscribe, () => chats, () => chats);
}
export const newChatId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
