// One library book: its chapters.
import { Text } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';

import { Button, ErrorView, Loading, wide } from '@/components/ui';
import { enc, getJSON } from '@/lib/api';
import { useAsync, useT, useTheme } from '@/lib/hooks';
import { t as translate } from '@/lib/i18n';
import type { Lang, LibraryBook } from '@/lib/types';

export default function LibraryBookScreen() {
  const c = useTheme();
  const t = useT();
  const { id, lang: l } = useLocalSearchParams<{ id: string; lang?: string }>();
  const lang: Lang = l === 'en' ? 'en' : 'ar';
  const { data, error, loading, reload } = useAsync(() => getJSON<LibraryBook>(`library/${lang}/${enc(id)}/book.json`), [id, lang]);
  const rtl = lang === 'ar';

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorView error={error || new Error(t('offlineError'))} onRetry={reload} />;

  return (
    <>
      <Stack.Screen options={{ title: data.t }} />
      <FlatList
        style={{ backgroundColor: c.bg }}
        contentContainerStyle={[styles.pad, wide]}
        data={data.ch}
        keyExtractor={(_, i) => String(i)}
        ListHeaderComponent={
          <View style={styles.head}>
            <Text style={[styles.title, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{data.t}</Text>
            {data.a ? <Text style={{ color: c.muted, fontSize: 15, textAlign: rtl ? 'right' : 'left' }}>{[data.a, data.by].filter(Boolean).join(' · ')}</Text> : null}
            {data.pd ? <Text style={[styles.free, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{translate(lang, 'libFreeWhy', { w: data.pd })}</Text> : null}
            {data.src?.includes('archive.org') ? <Text style={[styles.free, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{translate(lang, 'libFromScan')}</Text> : null}
          </View>
        }
        ListFooterComponent={data.src ? <View style={styles.foot}><Button title={t('openSource')} kind="ghost" small icon="link" onPress={() => void Linking.openURL(data.src as string)} /></View> : undefined}
        renderItem={({ item, index }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/library/[id]/[n]', params: { id, n: String(index + 1), lang } })}
            style={({ pressed }) => [styles.item, { backgroundColor: c.card, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row', opacity: pressed ? 0.7 : 1 }]}>
            <Text style={[styles.num, { color: c.verseNum }]}>{index + 1}</Text>
            <Text style={[styles.flex, { color: c.text, fontSize: 16, textAlign: rtl ? 'right' : 'left' }]}>{item.t}</Text>
          </Pressable>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: 16, paddingBottom: 48 },
  head: { gap: 4, marginBottom: 14 },
  free: { fontSize: 12.5, lineHeight: 18 },
  title: { fontSize: 24, fontWeight: '800' },
  item: { alignItems: 'center', gap: 12, padding: 14, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, marginBottom: 6 },
  num: { fontSize: 14, fontWeight: '800', minWidth: 24, textAlign: 'center' },
  foot: { marginTop: 14, alignItems: 'center' },
});
