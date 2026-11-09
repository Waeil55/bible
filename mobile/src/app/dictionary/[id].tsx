// One dictionary entry. Verse links open the reader; links to other entries open them on top.
import { Text } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useButtonsRoom } from '@/components/AskFab';
import { Html } from '@/components/Html';
import { Button, ErrorView, Loading, wide } from '@/components/ui';
import { enc, getJSON } from '@/lib/api';
import { askHelper } from '@/lib/askHelper';
import { useAsync, useT, useTheme } from '@/lib/hooks';
import { t as translate } from '@/lib/i18n';
import { plainText, usePage } from '@/lib/page';
import { openVerseRef } from '@/lib/refs';
import type { DictionaryEntry, Lang } from '@/lib/types';

export default function DictionaryEntryScreen() {
  const c = useTheme();
  const room = useButtonsRoom();
  const t = useT();
  const { id, lang: l } = useLocalSearchParams<{ id: string; lang?: string }>();
  const lang: Lang = l === 'en' ? 'en' : 'ar';
  const { data, error, loading, reload } = useAsync(() => getJSON<DictionaryEntry>(`dictionary/${lang}/${enc(id)}.json`), [id, lang]);
  const pageInfo = useMemo(() => (data ? { title: `${t('dictionary')} · ${data.t}`, text: plainText(data.h) } : null), [data, t]);
  usePage(pageInfo);

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorView error={error || new Error(t('offlineError'))} onRetry={reload} />;
  const rtl = lang === 'ar';

  return (
    <>
      <Stack.Screen options={{ title: data.t }} />
      <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.pad, wide, { paddingBottom: Math.max(60, room) }]}>
        <Text selectable style={[styles.title, { color: c.text, textAlign: rtl ? 'right' : 'left', fontFamily: rtl ? 'Amiri_700Bold' : 'CrimsonPro_600SemiBold' }]}>{data.t}</Text>
        <Html html={data.h} onRef={openVerseRef} onEntry={(e) => router.push({ pathname: '/dictionary/[id]', params: { id: e, lang } })} />
        {/* the helper on this word, in the entry's language, reading the entry */}
        <View style={styles.ask}>
          <Button title={translate(lang, 'askWord')} icon="sparkles" kind="soft" onPress={() => askHelper(translate(lang, 'wordQ', { w: data.t.split('|')[0].trim() }), undefined, { title: `${t('dictionary')} · ${data.t}`, text: plainText(data.h) })} />
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 18, paddingBottom: 60 },
  title: { fontSize: 28, marginBottom: 10 },
  ask: { marginTop: 22 },
});
