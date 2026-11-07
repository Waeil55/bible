// The daily reading reminder, on phones only: on or off, and at what hour.
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { useLang, useT, useTheme } from '@/lib/hooks';
import { dailyReminderHour, remindersAvailable, setDailyReminder } from '@/lib/reminders';
import { Chip, ChipRow } from './ui';

const HOURS = [6, 7, 8, 12, 18, 20, 21, 22];
const FIRST_HOUR = 8;
const label = (h: number) => `${String(h).padStart(2, '0')}:00`;

export function ReminderCard() {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const align = rtl ? 'right' : 'left';
  const [hour, setHour] = useState<number | null>(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (remindersAvailable) void dailyReminderHour().then(setHour).catch(() => undefined);
  }, []);

  if (!remindersAvailable) return null;

  const choose = async (h: number | null) => {
    const result = await setDailyReminder(h, t('rmTitle'), t('rmBody')).catch(() => 'denied' as const);
    setDenied(result === 'denied');
    setHour(result === 'on' ? h : null);
  };

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={[styles.line, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: c.text, textAlign: align }]}>{t('rmTitle')}</Text>
          <Text style={{ color: c.muted, fontSize: 13, lineHeight: 18, textAlign: align }}>{denied ? t('rmDenied') : t('rmSub')}</Text>
        </View>
        <Switch value={hour != null} onValueChange={(on) => void choose(on ? FIRST_HOUR : null)} trackColor={{ true: c.tint, false: c.border }} accessibilityLabel={t('rmTitle')} />
      </View>
      {hour != null ? (
        <ChipRow>
          {HOURS.map((h) => <Chip key={h} label={label(h)} active={hour === h} onPress={() => void choose(h)} />)}
        </ChipRow>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  line: { alignItems: 'center', gap: 12 },
  title: { fontSize: 16, fontWeight: '700' },
});
