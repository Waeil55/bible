// Church and class notifications on this phone: on or off. Phones only, and only with an account (the notices are the
// account's). Turning it on asks the phone's permission at that moment, never before.
import { Text } from '@/components/ScaledText';
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { useLang, useT, useTheme } from '@/lib/hooks';
import { pushAvailable, pushIsOn, turnOffPush, turnOnPush } from '@/lib/push';
import { useApp } from '@/lib/store';

export function PushCard() {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const align = rtl ? 'right' : 'left';
  const uid = useApp((s) => s.session?.userId);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<'denied' | 'failed' | null>(null);

  useEffect(() => {
    if (pushAvailable && uid) void pushIsOn().then(setOn).catch(() => undefined);
  }, [uid]);

  if (!pushAvailable || !uid) return null;

  const choose = async (v: boolean) => {
    setBusy(true);
    setNote(null);
    try {
      if (v) {
        const r = await turnOnPush();
        setOn(r === 'on');
        if (r === 'denied') setNote('denied');
      } else {
        await turnOffPush();
        setOn(false);
      }
    } catch {
      setNote('failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <View style={styles.flex}>
        <Text style={[styles.title, { color: c.text, textAlign: align }]}>{t('pushTitle')}</Text>
        <Text style={{ color: note ? '#c0392b' : c.muted, fontSize: 13, lineHeight: 18, textAlign: align }}>
          {note === 'denied' ? t('pushDenied') : note === 'failed' ? t('pushFailed') : t('pushSub')}
        </Text>
      </View>
      <Switch value={on} disabled={busy} onValueChange={(v) => void choose(v)} trackColor={{ true: c.tint, false: c.border }} accessibilityLabel={t('pushTitle')} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 12, alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '700' },
});
