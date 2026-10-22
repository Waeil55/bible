// Accounts and sync through a Supabase project (EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY),
// using its plain HTTP API (no native modules, so it works in Expo Go). The table is in supabase/schema.sql.
// Without these settings the app keeps the profile on the phone and every feature still works.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { CONFIG, cloudConfigured } from './config';

export interface Session {
  userId: string;
  email: string;
  name: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // ms
}

const KEY = 'agape.session';
const secure = Platform.OS !== 'web';

async function readKey(): Promise<string | null> {
  try {
    return secure ? await SecureStore.getItemAsync(KEY) : await AsyncStorage.getItem(KEY);
  } catch {
    return null;
  }
}
async function writeKey(v: string | null): Promise<void> {
  try {
    if (v === null) {
      if (secure) await SecureStore.deleteItemAsync(KEY);
      else await AsyncStorage.removeItem(KEY);
    } else if (secure) await SecureStore.setItemAsync(KEY, v);
    else await AsyncStorage.setItem(KEY, v);
  } catch {
    /* the session simply is not remembered */
  }
}

export class AuthError extends Error {
  constructor(message: string, public code = 'AUTH') {
    super(message);
  }
}

function headers(token?: string): Record<string, string> {
  const h: Record<string, string> = { apikey: CONFIG.supabaseAnonKey, 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

async function call<T>(path: string, init: RequestInit): Promise<T> {
  if (!cloudConfigured()) throw new AuthError('Accounts are not set up yet.', 'NOT_CONFIGURED');
  let r: Response;
  try {
    r = await fetch(CONFIG.supabaseUrl + path, init);
  } catch {
    throw new AuthError('No connection. Try again when you are online.', 'OFFLINE');
  }
  const text = await r.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!r.ok) {
    const msg = (body && (body.msg || body.error_description || body.message || body.error)) || `Error ${r.status}`;
    throw new AuthError(String(msg), String(r.status));
  }
  return body as T;
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: { id: string; email: string; user_metadata?: { name?: string } };
}

const toSession = (t: TokenResponse): Session => ({
  userId: t.user.id,
  email: t.user.email,
  name: (t.user.user_metadata && t.user.user_metadata.name) || t.user.email.split('@')[0],
  accessToken: t.access_token,
  refreshToken: t.refresh_token,
  expiresAt: Date.now() + (t.expires_in || 3600) * 1000,
});

export async function signIn(email: string, password: string): Promise<Session> {
  const t = await call<TokenResponse>('/auth/v1/token?grant_type=password', { method: 'POST', headers: headers(), body: JSON.stringify({ email: email.trim(), password }) });
  const s = toSession(t);
  await writeKey(JSON.stringify(s));
  return s;
}

/** Creates the account. Returns a session when the project does not ask for email confirmation, else null. */
export async function signUp(email: string, password: string, name: string): Promise<Session | null> {
  const r = await call<Partial<TokenResponse> & { id?: string }>('/auth/v1/signup', {
    method: 'POST', headers: headers(), body: JSON.stringify({ email: email.trim(), password, data: { name: name.trim() } }),
  });
  if (r && r.access_token && r.user) {
    const s = toSession(r as TokenResponse);
    await writeKey(JSON.stringify(s));
    return s;
  }
  return null;
}

export async function signOut(s: Session | null): Promise<void> {
  if (s) await call('/auth/v1/logout', { method: 'POST', headers: headers(s.accessToken) }).catch(() => undefined);
  await writeKey(null);
}

/** Deletes the account and its synced data for good (supabase/schema.sql, delete_account), then forgets the session. */
export async function deleteAccount(s: Session): Promise<void> {
  const live = (await fresh(s)) || s;
  await call('/rest/v1/rpc/delete_account', { method: 'POST', headers: headers(live.accessToken), body: '{}' });
  await writeKey(null);
}

/** The remembered session, refreshed when it is about to expire (null when signed out or the refresh fails). */
export async function restore(): Promise<Session | null> {
  const raw = await readKey();
  if (!raw) return null;
  let s: Session;
  try {
    s = JSON.parse(raw) as Session;
  } catch {
    return null;
  }
  return fresh(s);
}

export async function fresh(s: Session): Promise<Session | null> {
  if (s.expiresAt - Date.now() > 60_000) return s;
  try {
    const t = await call<TokenResponse>('/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: headers(), body: JSON.stringify({ refresh_token: s.refreshToken }) });
    const n = toSession(t);
    await writeKey(JSON.stringify(n));
    return n;
  } catch (e) {
    if (e instanceof AuthError && e.code === 'OFFLINE') return s; // keep it; refreshed when online
    await writeKey(null);
    return null;
  }
}

// ---------- the user's data (one JSON document per user) ----------
export interface CloudDoc<T> {
  data: T;
  updated_at: string;
}

export async function pull<T>(s: Session): Promise<CloudDoc<T> | null> {
  const rows = await call<CloudDoc<T>[]>(`/rest/v1/user_data?select=data,updated_at&user_id=eq.${encodeURIComponent(s.userId)}`, { method: 'GET', headers: headers(s.accessToken) });
  return rows && rows.length ? rows[0] : null;
}

export async function push<T>(s: Session, data: T): Promise<void> {
  await call('/rest/v1/user_data', {
    method: 'POST',
    headers: { ...headers(s.accessToken), Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: s.userId, data, updated_at: new Date().toISOString() }),
  });
}
