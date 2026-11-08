// Church and class notifications on this phone (push). The backend sends each new notice in the reader's inbox
// (users/{uid}/notifications) to the phones listed in users/{uid}/devices (firebase/functions/src/push.js). This phone
// lists itself only when the reader turns it on, and takes itself off when they turn it off or sign out. An iPhone
// gives an Expo push token (Expo's service holds the Apple key, kept by EAS); an Android phone gives its Firebase token.
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import type { Href } from 'expo-router';
import { Platform } from 'react-native';

import { put, remove } from './cloud';
import { getState } from './store';

/** Only phones: a browser tab cannot be woken by these. */
export const pushAvailable = Platform.OS === 'ios' || Platform.OS === 'android';

export const PUSH_CHANNEL = 'church';
const KEY = 'push.v1';
let notifications = (): Promise<typeof import('expo-notifications')> => import('expo-notifications');

/** Tests hand in a stand-in phone (jest cannot load a module with import()). */
export function setNotificationsForTests(fake: unknown) {
  notifications = async () => fake as typeof import('expo-notifications');
}

interface Saved { on: boolean; uid?: string; id?: string }

async function saved(): Promise<Saved> {
  try {
    return { on: false, ...(JSON.parse((await AsyncStorage.getItem(KEY)) || 'null') || {}) };
  } catch {
    return { on: false };
  }
}
const save = (s: Saved) => AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => undefined);

/** A short document id for a token (an Android token is longer than an id may be). */
export function deviceId(token: string, platform: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < token.length; i++) {
    const ch = token.charCodeAt(i);
    a = Math.imul(a ^ ch, 0x01000193) >>> 0;
    b = Math.imul(b ^ ch, 0x5bd1e995) >>> 0;
  }
  return `${platform}_${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`;
}

/** Whether this phone is set to get the reader's notifications. */
export async function pushIsOn(): Promise<boolean> {
  const s = await saved();
  return s.on && Boolean(s.uid) && s.uid === getState().session?.userId;
}

async function register(N: typeof import('expo-notifications'), uid: string): Promise<string> {
  if (Platform.OS === 'android') {
    await N.setNotificationChannelAsync(PUSH_CHANNEL, { name: getState().prefs.uiLang === 'ar' ? 'الكنيسة والفصول' : 'Church and classes', importance: N.AndroidImportance.HIGH });
  }
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
  const { token, type } = Platform.OS === 'ios'
    ? { token: (await N.getExpoPushTokenAsync({ projectId })).data, type: 'expo' as const }
    : { token: String((await N.getDevicePushTokenAsync()).data), type: 'fcm' as const };
  const id = deviceId(token, Platform.OS);
  await put(`users/${uid}/devices/${id}`, { token, type, platform: Platform.OS, lang: getState().prefs.uiLang === 'ar' ? 'ar' : 'en' }, ['updatedAt']);
  return id;
}

/**
 * Turns this phone's notifications on: asks the phone's permission, then lists the phone under the reader's account.
 * 'denied': the phone does not allow this app's notifications; 'signedOut': there is no account to send them for.
 */
export async function turnOnPush(): Promise<'on' | 'denied' | 'signedOut'> {
  const uid = getState().session?.userId;
  if (!pushAvailable || !uid) return 'signedOut';
  const N = await notifications();
  const asked = await N.requestPermissionsAsync();
  if (!asked.granted) return 'denied';
  const old = await saved();
  const id = await register(N, uid);
  if (old.on && old.uid === uid && old.id && old.id !== id) await remove(`users/${uid}/devices/${old.id}`).catch(() => undefined);
  await save({ on: true, uid, id });
  return 'on';
}

/** Takes this phone off the reader's list (turned off, or signing out). */
export async function turnOffPush(): Promise<void> {
  const s = await saved();
  const uid = getState().session?.userId;
  if (s.on && s.id && s.uid && s.uid === uid) await remove(`users/${uid}/devices/${s.id}`).catch(() => undefined);
  await save({ on: false });
}

/**
 * At each start: keeps the listing fresh (a phone's token can change, and the language the texts come in), or takes
 * the phone off when the reader stopped this app's notifications in the phone's settings.
 */
export async function refreshPush(): Promise<void> {
  if (!pushAvailable) return;
  const s = await saved();
  const uid = getState().session?.userId;
  if (!s.on || !uid || s.uid !== uid) return;
  const N = await notifications();
  const perm = await N.getPermissionsAsync();
  if (!perm.granted) return turnOffPush();
  const id = await register(N, uid);
  if (s.id && s.id !== id) await remove(`users/${uid}/devices/${s.id}`).catch(() => undefined);
  if (id !== s.id) await save({ ...s, id });
}

/** What a notice points at, as the inbox and a tapped notification both open it. */
export interface NoticeTarget { kind?: string; postId?: string; churchId?: string; classId?: string; challengeId?: string; itemId?: string }

export function noticeLink(n: NoticeTarget): Href | null {
  if (n.postId) return { pathname: '/post/[id]', params: { id: n.postId } };
  if (n.classId && n.challengeId) return { pathname: n.kind === 'classExam' || n.kind === 'classExamDone' ? '/class-exam' : '/class-challenge', params: { id: n.classId, ch: n.challengeId } };
  if (n.classId && n.kind === 'classHand') return { pathname: '/class-hands', params: { id: n.classId } };
  if (n.classId && (n.kind === 'classComment' || n.kind === 'classReactions')) return { pathname: '/class-feed', params: { id: n.classId, item: n.itemId || '' } };
  if (n.classId && n.kind === 'classBadge') return { pathname: '/class-board', params: { id: n.classId } };
  if (n.classId && n.kind === 'classStudy') return { pathname: '/class-study', params: { id: n.classId } };
  if (n.classId) return { pathname: '/class/[id]', params: { id: n.classId } };
  if (n.kind === 'invitation') return '/invite';
  if (n.kind === 'channelRequest' || n.kind === 'urgentReport' || n.kind === 'budget') return '/owner';
  if (n.churchId) return { pathname: '/church/[id]', params: { id: n.churchId } };
  return null;
}
