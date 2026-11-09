// The Agpeya: the hours, with the prayer for the present time marked.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { ErrorView, Loading, Page } from '@/components/ui';
import { hourAt } from '@/lib/agpeya';
import { getJSON } from '@/lib/api';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';
import type { AgpeyaHourInfo } from '@/lib/types';


export default function AgpeyaScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const readLang = useApp((s) => s.prefs.readLang);
  const { data, error, loading, reload } = useAsync(() => getJSON<AgpeyaHourInfo[]>(`agpeya/${readLang}.json`), [readLang]);
  const now = hourAt();
  const ar = readLang === 'ar';

  return (
    <Page>
      <Text style={[styles.intro, { color: c.muted, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{t('agpeyaSub')}</Text>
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
  intro: { fontSize: 15, marginBottom: 14 },
  grid: { gap: 12 },
  card: { borderRadius: 18, padding: 16, borderWidth: StyleSheet.hairlineWidth },
  cardTop: { justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  badge: { fontSize: 12, fontWeight: '800' },
  title: { fontSize: 22 },
  sub: { fontSize: 13, marginTop: 4 },
});
