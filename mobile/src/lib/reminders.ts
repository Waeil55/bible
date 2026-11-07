// The daily reading reminder: a notification this phone schedules for itself. Nothing is sent from a server and nothing
// leaves the phone. The phone's own schedule says whether it is on, so a reminder belongs to the one phone it was set on.
import { Platform } from 'react-native';

const ID = 'daily-reading';
const CHANNEL = 'reading';

/** A browser cannot be relied on to wake up for a daily notification. */
export const remindersAvailable = Platform.OS !== 'web';

const notifications = () => import('expo-notifications');

/** The hour the reminder rings at, or null when there is none. */
export async function dailyReminderHour(): Promise<number | null> {
  if (!remindersAvailable) return null;
  const N = await notifications();
  const all = await N.getAllScheduledNotificationsAsync();
  const trigger = all.find((x) => x.identifier === ID)?.trigger as { hour?: number; dateComponents?: { hour?: number } } | null | undefined;
  return trigger?.hour ?? trigger?.dateComponents?.hour ?? null;
}

/** Sets the reminder (hour null: takes it away). 'denied': the phone does not allow this app's notifications. */
export async function setDailyReminder(hour: number | null, title: string, body: string): Promise<'on' | 'off' | 'denied'> {
  if (!remindersAvailable) return 'off';
  const N = await notifications();
  await N.cancelScheduledNotificationAsync(ID).catch(() => undefined);
  if (hour == null) return 'off';
  const asked = await N.requestPermissionsAsync();
  if (!asked.granted) return 'denied';
  if (Platform.OS === 'android') await N.setNotificationChannelAsync(CHANNEL, { name: title, importance: N.AndroidImportance.DEFAULT });
  await N.scheduleNotificationAsync({
    identifier: ID,
    content: { title, body },
    trigger: { type: N.SchedulableTriggerInputTypes.DAILY, hour, minute: 0, channelId: CHANNEL },
  });
  return 'on';
}
