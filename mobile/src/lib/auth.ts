// Accounts and sync through the Firebase project (EXPO_PUBLIC_FIREBASE_*), using its plain HTTP APIs (Identity
// Toolkit for sign-in, Firestore for the user's data), so no native modules: it works in Expo Go. The data lives in
// userData/{uid}, readable and writable by that user only (firebase/firestore.rules).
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
  signedInAt?: number; // ms: when the password was last typed (Firebase deletes accounts only after a recent sign-in)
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

// Firebase error codes, in words a reader understands.
const MESSAGES: Record<string, string> = {
  EMAIL_EXISTS: 'An account with this email already exists. Sign in instead.',
  EMAIL_NOT_FOUND: 'Wrong email or password.',
  INVALID_PASSWORD: 'Wrong email or password.',
  INVALID_LOGIN_CREDENTIALS: 'Wrong email or password.',
  USER_DISABLED: 'This account has been suspended.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a few minutes and try again.',
  WEAK_PASSWORD: 'Choose a password of at least 6 characters.',
  INVALID_EMAIL: 'This email address is not valid.',
  OPERATION_NOT_ALLOWED: 'Accounts are not switched on yet.',
  CONFIGURATION_NOT_FOUND: 'Accounts are not switched on yet.',
  CREDENTIAL_TOO_OLD_LOGIN_AGAIN: 'For your safety, sign out and sign in again, then delete the account.',
};

/** One request; a 404 gives null when allowed (a user with no synced data yet). */
async function call<T>(url: string, init: RequestInit, allow404 = false): Promise<T | null> {
  if (!cloudConfigured()) throw new AuthError('Accounts are not set up yet.', 'NOT_CONFIGURED');
  let r: Response;
  try {
    r = await fetch(url, init);
  } catch {
    throw new AuthError('No connection. Try again when you are online.', 'OFFLINE');
  }
  if (allow404 && r.status === 404) return null;
  const text = await r.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!r.ok) {
    const raw = String((body && body.error && (body.error.message || body.error.status)) || `Error ${r.status}`);
    const code = raw.split(/[ :]/)[0];
    throw new AuthError(MESSAGES[code] || raw, code);
  }
  return body as T;
}

const apiKey = () => encodeURIComponent(CONFIG.firebase.apiKey);
const account = async <T>(op: string, body: unknown): Promise<T> =>
  (await call<T>(`https://identitytoolkit.googleapis.com/v1/accounts:${op}?key=${apiKey()}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })) as T;

interface TokenResponse {
  idToken: string;
  refreshToken: string;
  expiresIn: string;
  localId: string;
  email: string;
  displayName?: string;
}

const toSession = (t: TokenResponse, name?: string): Session => ({
  userId: t.localId,
  email: t.email,
  name: name || t.displayName || t.email.split('@')[0],
  accessToken: t.idToken,
  refreshToken: t.refreshToken,
  expiresAt: Date.now() + (Number(t.expiresIn) || 3600) * 1000,
  signedInAt: Date.now(),
});

export async function signIn(email: string, password: string): Promise<Session> {
  const s = toSession(await account<TokenResponse>('signInWithPassword', { email: email.trim(), password, returnSecureToken: true }));
  await writeKey(JSON.stringify(s));
  return s;
}

/** Creates the account and signs in at once; the caller then sends the confirmation email (sendVerification). (Firebase never returns null.) */
export async function signUp(email: string, password: string, name: string): Promise<Session | null> {
  const t = await account<TokenResponse>('signUp', { email: email.trim(), password, returnSecureToken: true });
  const n = name.trim();
  if (n) await account('update', { idToken: t.idToken, displayName: n, returnSecureToken: false }).catch(() => undefined);
  const s = toSession(t, n);
  await writeKey(JSON.stringify(s));
  return s;
}

/** Sends (or sends again) the email that confirms the address; throws with the reason when Firebase refuses. */
export async function sendVerification(s: Session): Promise<void> {
  const live = (await fresh(s)) || s;
  await account('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken: live.accessToken });
}

/** Whether the address has been confirmed (null when it cannot be checked, e.g. offline). */
export async function emailVerified(s: Session): Promise<boolean | null> {
  try {
    const live = (await fresh(s)) || s;
    const r = await account<{ users?: { emailVerified?: boolean }[] }>('lookup', { idToken: live.accessToken });
    return Boolean(r.users && r.users[0] && r.users[0].emailVerified);
  } catch {
    return null;
  }
}

/** Sends a password-reset email; Firebase's own page sets the new password. */
export async function resetPassword(email: string): Promise<void> {
  await account('sendOobCode', { requestType: 'PASSWORD_RESET', email: email.trim() });
}

export async function signOut(_s: Session | null): Promise<void> {
  await writeKey(null); // ID tokens expire within the hour; forgetting the refresh token signs this phone out.
}

/** Deletes the synced data and the account for good, then forgets the session. */
export async function deleteAccount(s: Session): Promise<void> {
  // Checked first, so nothing is removed when Firebase would then refuse to delete the account itself.
  if (!s.signedInAt || Date.now() - s.signedInAt > 4 * 60_000) throw new AuthError(MESSAGES.CREDENTIAL_TOO_OLD_LOGIN_AGAIN, 'CREDENTIAL_TOO_OLD_LOGIN_AGAIN');
  const live = (await fresh(s)) || s;
  await call(docUrl(live), { method: 'DELETE', headers: bearer(live) }, true);
  await account('delete', { idToken: live.accessToken });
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
    const t = (await call<{ id_token: string; refresh_token: string; expires_in: string }>(`https://securetoken.googleapis.com/v1/token?key=${apiKey()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(s.refreshToken)}`,
    }))!;
    const n: Session = { ...s, accessToken: t.id_token, refreshToken: t.refresh_token, expiresAt: Date.now() + (Number(t.expires_in) || 3600) * 1000 };
    await writeKey(JSON.stringify(n));
    return n;
  } catch (e) {
    if (e instanceof AuthError && e.code === 'OFFLINE') return s; // keep it; refreshed when online
    await writeKey(null);
    return null;
  }
}

// ---------- the user's data (one Firestore document per user: userData/{uid}) ----------
export interface CloudDoc<T> {
  data: T;
  updated_at: string;
}

const docUrl = (s: Session) =>
  `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(CONFIG.firebase.projectId)}/databases/(default)/documents/userData/${encodeURIComponent(s.userId)}`;
const bearer = (s: Session) => ({ Authorization: `Bearer ${s.accessToken}`, 'Content-Type': 'application/json' });

interface FirestoreDoc {
  fields?: { json?: { stringValue?: string }; updatedAt?: { stringValue?: string } };
}

export async function pull<T>(s: Session): Promise<CloudDoc<T> | null> {
  const d = await call<FirestoreDoc>(docUrl(s), { method: 'GET', headers: bearer(s) }, true);
  const f = d && d.fields;
  if (!f || !f.json || !f.json.stringValue) return null;
  return { data: JSON.parse(f.json.stringValue) as T, updated_at: (f.updatedAt && f.updatedAt.stringValue) || '' };
}

export async function push<T>(s: Session, data: T): Promise<void> {
  await call(docUrl(s), {
    method: 'PATCH',
    headers: bearer(s),
    body: JSON.stringify({ fields: { json: { stringValue: JSON.stringify(data) }, updatedAt: { stringValue: new Date().toISOString() } } }),
  });
}
