// The Agpeya: the hours, with the prayer for the present time marked.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { ErrorView, Loading, Page, Title } from '@/components/ui';
import { getJSON } from '@/lib/api';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';
import type { AgpeyaHourInfo } from '@/lib/types';

const HOUR_TIME: Record<string, [number, number]> = { prime: [6, 9], terce: [9, 12], sext: [12, 15], none: [15, 17], vespers: [17, 18], compline: [18, 21], veil: [21, 24], midnight: [0, 6] };
const nowHour = () => {
  const h = new Date().getHours();
  return Object.keys(HOUR_TIME).find((k) => h >= HOUR_TIME[k][0] && h < HOUR_TIME[k][1]) || 'prime';
};

export default function AgpeyaScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const readLang = useApp((s) => s.prefs.readLang);
  const { data, error, loading, reload } = useAsync(() => getJSON<AgpeyaHourInfo[]>(`agpeya/${readLang}.json`), [readLang]);
  const now = nowHour();
  const ar = readLang === 'ar';

  return (
    <Page>
      <Title sub={t('agpeyaSub')}>{t('agpeya')}</Title>
      {loading && !data ? <Loading /> : error ? <ErrorView error={error} onRetry={reload} /> : (
        <View style={styles.grid}>
          {(data || []).map((h) => {
            const isNow = h.id === now;
            return (
              <Pressable
                key={h.id}
                onPress={() => router.push({ pathname: '/agpeya/[hour]', params: { hour: h.id } })}
                style={({ pressed }) => [styles.card, { backgroundColor: isNow ? c.tint : c.card, borderColor: c.border, opacity: pressed ? 0.8 : 1 }]}>
                <View style={[styles.cardTop, { flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
                  <Icon name="agpeya" color={isNow ? (c.dark ? '#18130e' : '#fff') : c.tint} size={20} />
                  {isNow ? <Text style={[styles.badge, { color: c.dark ? '#18130e' : '#fff' }]}>{t('nowHour')}</Text> : null}
                </View>
                <Text style={[styles.title, { color: isNow ? (c.dark ? '#18130e' : '#fff') : c.text, textAlign: ar ? 'right' : 'left', fontFamily: ar ? 'Amiri_700Bold' : 'CrimsonPro_600SemiBold' }]}>{h.title}</Text>
                <Text numberOfLines={2} style={[styles.sub, { color: isNow ? (c.dark ? '#3a2410' : 'rgba(255,255,255,0.85)') : c.muted, textAlign: ar ? 'right' : 'left' }]}>
                  {h.sections.length} · {h.sections.slice(0, 3).join(ar ? '، ' : ', ')}…
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 12 },
  card: { borderRadius: 18, padding: 16, borderWidth: StyleSheet.hairlineWidth },
  cardTop: { justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  badge: { fontSize: 12, fontWeight: '800' },
  title: { fontSize: 22 },
  sub: { fontSize: 13, marginTop: 4 },
});
