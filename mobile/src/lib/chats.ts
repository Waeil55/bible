// The Bible Helper's conversations, kept on this phone only (never sent anywhere): the latest 50, each with its
// last 40 messages, newest first. The Ask screen saves the open conversation after every answer.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import type { HelperSource } from '../engine';

export interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
  sources?: HelperSource[];
  error?: boolean;
}
export interface Chat {
  id: string;
  title: string;
  t: number;
  msgs: ChatMsg[];
}

const KEY = 'agape.chats';
export const MAX_CHATS = 50;
export const MAX_MSGS = 40;

let chats: Chat[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  // the saved conversations are read when a screen first shows them
  void load();
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The title of a conversation: its first question, on one line, not too long. */
export function chatTitle(msgs: ChatMsg[]): string {
  const q = msgs.find((m) => m.role === 'user')?.text || '';
  const one = q.replace(/\s+/g, ' ').trim();
  return one.length > 70 ? one.slice(0, 69).trimEnd() + '…' : one;
}

/** The list after saving one conversation: newest first, capped, empty ones dropped. */
export function withChat(list: Chat[], chat: Chat): Chat[] {
  const msgs = chat.msgs.filter((m) => m.text.trim()).slice(-MAX_MSGS);
  const rest = list.filter((c) => c.id !== chat.id);
  if (!msgs.some((m) => m.role === 'user')) return rest;
  return [{ ...chat, msgs, title: chatTitle(msgs) }, ...rest].sort((a, b) => b.t - a.t).slice(0, MAX_CHATS);
}

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Chat[]) : [];
    chats = Array.isArray(parsed) ? parsed.filter((c) => c && typeof c.id === 'string' && Array.isArray(c.msgs)) : [];
  } catch {
    chats = [];
  }
  emit();
}
const persist = () => void AsyncStorage.setItem(KEY, JSON.stringify(chats)).catch(() => undefined);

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

export function useChats(): Chat[] {
  return useSyncExternalStore(subscribe, () => chats, () => chats);
}
export const newChatId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
