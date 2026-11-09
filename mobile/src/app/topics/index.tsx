// Nave's Topical Bible: start from a chosen topic, or find any of its 5,322 topics by name.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { ErrorView, Field, Loading, SectionTitle, wide } from '@/components/ui';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { loadTopicsIndex } from '@/lib/study';

const open = (n: number) => router.push({ pathname: '/topics/[n]', params: { n: String(n) } });
const fold = (s: string) => s.toLowerCase().replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

export default function TopicsScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = rtl ? 'right' : 'left';
  const [q, setQ] = useState('');
  const { data, error, loading, reload } = useAsync(() => loadTopicsIndex(), []);

  const list = useMemo(() => {
    if (!data) return [];
    const f = fold(q.trim());
    const all = data.names.map((name, n) => ({ n, name }));
    if (!f) return all;
    // the chosen topics also answer to their Arabic names
    const arabic = new Set(data.featured.filter(([, ar]) => fold(ar).includes(f)).map(([n]) => n));
    const starts = all.filter((x) => fold(x.name).startsWith(f) || arabic.has(x.n));
    const inside = all.filter((x) => !fold(x.name).startsWith(f) && !arabic.has(x.n) && fold(x.name).includes(f));
    return [...starts, ...inside];
  }, [data, q]);

  if (loading && !data) return <Loading />;
  if (!data) return <ErrorView error={error || new Error(t('offlineError'))} onRetry={reload} />;

  const header = (
    <View style={styles.top}>
      <Field value={q} onChangeText={setQ} placeholder={t('tpSearchPh')} autoCorrect={false} clearButtonMode="while-editing" style={{ textAlign: align }} />
      {!q.trim() ? (
        <>
          <Text style={[styles.note, { color: c.muted, textAlign: align }]}>{t('tpNote', { n: data.names.length.toLocaleString('en-US') })}</Text>
          <SectionTitle>{t('tpFeatured')}</SectionTitle>
          <View style={[styles.cards, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            {data.featured.map(([n, ar]) => (
              <Pressable key={n} onPress={() => open(n)} accessibilityRole="button" style={({ pressed }) => [styles.card, { backgroundColor: c.chip, opacity: pressed ? 0.7 : 1 }]}>
                <Text numberOfLines={1} style={{ color: c.tint, fontWeight: '700', fontSize: 14.5 }}>{rtl ? ar : data.names[n]}</Text>
              </Pressable>
            ))}
          </View>
          <SectionTitle>{t('tpAll')}</SectionTitle>
        </>
      ) : null}
    </View>
  );

  return (
    <FlatList
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.pad, wide]}
      data={list}
      keyExtractor={(x) => String(x.n)}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={header}
      initialNumToRender={20}
      windowSize={9}
      renderItem={({ item }) => (
        <Pressable onPress={() => open(item.n)} accessibilityRole="button" style={({ pressed }) => [styles.row, { borderBottomColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row', opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[styles.flex, { color: c.text, fontSize: 16, textAlign: align }]}>{item.name}</Text>
          <Icon name={rtl ? 'left' : 'right'} size={13} color={c.muted} />
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: 16, paddingBottom: 56 },
  top: { gap: 10, marginBottom: 6 },
  note: { fontSize: 13, lineHeight: 19 },
  cards: { flexWrap: 'wrap', gap: 8 },
  card: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 16 },
  row: { alignItems: 'center', gap: 10, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
});
