// Push notifications on the phone (lib/push.ts): the phone lists itself under the account only when turned on, with
// the permission asked at that moment; it takes itself off when turned off, when the phone's setting is off, and for
// another account; and a tapped notice opens what it is about.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { deviceId, noticeLink, pushIsOn, refreshPush, setNotificationsForTests, turnOffPush, turnOnPush } from '@/lib/push';
import { setState } from '@/lib/store';

const writes: { op: string; path: string; data?: Record<string, unknown>; serverTime?: string[] }[] = [];
jest.mock('@/lib/cloud', () => ({
  put: jest.fn(async (path: string, data: Record<string, unknown>, serverTime: string[]) => { writes.push({ op: 'put', path, data, serverTime }); }),
  remove: jest.fn(async (path: string) => { writes.push({ op: 'remove', path }); }),
}));

const phone = { granted: true, token: 'ExponentPushToken[first]' };
setNotificationsForTests({
  requestPermissionsAsync: jest.fn(async () => ({ granted: phone.granted })),
  getPermissionsAsync: jest.fn(async () => ({ granted: phone.granted })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: phone.token, type: 'expo' })),
  getDevicePushTokenAsync: jest.fn(async () => ({ data: 'fcm-token', type: 'android' })),
  setNotificationChannelAsync: jest.fn(async () => null),
  AndroidImportance: { HIGH: 4 },
});

const signIn = (userId: string | null) => setState({ session: userId ? ({ userId, name: 'Mina' } as never) : null });

beforeEach(async () => {
  writes.length = 0;
  phone.granted = true;
  phone.token = 'ExponentPushToken[first]';
  await AsyncStorage.clear();
  signIn('u1');
});

test('nothing is listed without an account, or when the phone says no', async () => {
  signIn(null);
  expect(await turnOnPush()).toBe('signedOut');
  signIn('u1');
  phone.granted = false;
  expect(await turnOnPush()).toBe('denied');
  expect(writes).toEqual([]);
  expect(await pushIsOn()).toBe(false);
});

test('turned on: this phone is listed under the account with its token and language, and turned off it is removed', async () => {
  expect(await turnOnPush()).toBe('on');
  const id = deviceId('ExponentPushToken[first]', 'ios');
  expect(writes).toEqual([{ op: 'put', path: `users/u1/devices/${id}`, data: { token: 'ExponentPushToken[first]', type: 'expo', platform: 'ios', lang: expect.stringMatching(/^(ar|en)$/) }, serverTime: ['updatedAt'] }]);
  expect(await pushIsOn()).toBe(true);
  await turnOffPush();
  expect(writes[1]).toEqual({ op: 'remove', path: `users/u1/devices/${id}` });
  expect(await pushIsOn()).toBe(false);
});

test('at each start the listing follows a new token, and the phone leaves when its notifications were switched off', async () => {
  await turnOnPush();
  const first = deviceId('ExponentPushToken[first]', 'ios');
  phone.token = 'ExponentPushToken[second]';
  await refreshPush();
  const second = deviceId('ExponentPushToken[second]', 'ios');
  expect(writes.slice(1)).toEqual([
    expect.objectContaining({ op: 'put', path: `users/u1/devices/${second}` }),
    { op: 'remove', path: `users/u1/devices/${first}` },
  ]);
  writes.length = 0;
  phone.granted = false;
  await refreshPush();
  expect(writes).toEqual([{ op: 'remove', path: `users/u1/devices/${second}` }]);
  expect(await pushIsOn()).toBe(false);
});

test('someone else signing in on this phone is not listed by the first person\'s choice', async () => {
  await turnOnPush();
  writes.length = 0;
  signIn('u2');
  expect(await pushIsOn()).toBe(false);
  await refreshPush();
  expect(writes).toEqual([]);
});

test('a device id is short, safe for a document id, and the same for the same token', () => {
  const long = `fcm:${'A'.repeat(300)}`;
  expect(deviceId(long, 'android')).toMatch(/^android_[0-9a-f]{16}$/);
  expect(deviceId(long, 'android')).toBe(deviceId(long, 'android'));
  expect(deviceId('ExponentPushToken[a]', 'ios')).not.toBe(deviceId('ExponentPushToken[b]', 'ios'));
});

test('a tapped notice opens what it is about', () => {
  expect(noticeLink({ kind: 'announcement', postId: 'p1', churchId: 'c1' })).toEqual({ pathname: '/post/[id]', params: { id: 'p1' } });
  expect(noticeLink({ kind: 'classExam', classId: 'k1', challengeId: 'x' })).toEqual({ pathname: '/class-exam', params: { id: 'k1', ch: 'x' } });
  expect(noticeLink({ kind: 'classChallenge', classId: 'k1', challengeId: 'x' })).toEqual({ pathname: '/class-challenge', params: { id: 'k1', ch: 'x' } });
  expect(noticeLink({ kind: 'classHand', classId: 'k1' })).toEqual({ pathname: '/class-hands', params: { id: 'k1' } });
  expect(noticeLink({ kind: 'lesson', classId: 'k1', churchId: 'c1' })).toEqual({ pathname: '/class/[id]', params: { id: 'k1' } });
  expect(noticeLink({ kind: 'invitation' })).toBe('/invite');
  expect(noticeLink({ kind: 'urgentReport' })).toBe('/owner');
  expect(noticeLink({ kind: 'churchApproved', churchId: 'c1' })).toEqual({ pathname: '/church/[id]', params: { id: 'c1' } });
  expect(noticeLink({ kind: 'somethingNew' })).toBeNull();
});
