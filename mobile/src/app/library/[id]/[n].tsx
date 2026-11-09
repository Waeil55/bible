// A chapter of a library book, with previous / next.
import { Text } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useButtonsRoom } from '@/components/AskFab';
import { Html } from '@/components/Html';
import { ReadingSurface, useLook } from '@/components/Reading';
import { Button, ErrorView, Loading, wide } from '@/components/ui';
import { enc, getJSON } from '@/lib/api';
import { useAsync, useT } from '@/lib/hooks';
import { MARGINS } from '@/lib/look';
import { plainText, usePage } from '@/lib/page';
import { openVerseRef } from '@/lib/refs';
import type { Lang, LibraryBook } from '@/lib/types';

export default function LibraryChapterScreen() {
  // a chapter of a book is a reading page: the reading look's colours, paper, font and margins
  const look = useLook();
  const c = look.c;
  const room = useButtonsRoom();
  const t = useT();
  const { id, n: nParam, lang: l } = useLocalSearchParams<{ id: string; n: string; lang?: string }>();
  const lang: Lang = l === 'en' ? 'en' : 'ar';
  const n = Math.max(1, Number(nParam) || 1);
  const book = useAsync(() => getJSON<LibraryBook>(`library/${lang}/${enc(id)}/book.json`), [id, lang]);
  const ch = useAsync(() => getJSON<{ t: string; html: string }>(`library/${lang}/${enc(id)}/${n}.json`), [id, lang, n]);
  const total = book.data?.ch.length || 0;
  const rtl = lang === 'ar';
  const go = (k: number) => router.setParams({ n: String(k) });
  const bookTitle = book.data?.t;
  const pageInfo = useMemo(() => (ch.data ? { title: [bookTitle, ch.data.t].filter(Boolean).join(' — '), text: plainText(ch.data.html) } : null), [ch.data, bookTitle]);
  usePage(pageInfo);

  if (ch.loading && !ch.data) return <Loading />;
  if (ch.error || !ch.data) return <ErrorView error={ch.error || new Error(t('offlineError'))} onRetry={ch.reload} />;

  return (
    <>
      <Stack.Screen options={{ title: book.data?.t || t('library') }} />
      <ReadingSurface look={look} screen>
      <ScrollView key={n} contentContainerStyle={[styles.pad, wide, { paddingBottom: Math.max(60, room), paddingHorizontal: MARGINS[look.margin].page }]}>
        <Text style={[styles.title, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{ch.data.t}</Text>
        {total ? <Text style={{ color: c.muted, marginBottom: 12, textAlign: rtl ? 'right' : 'left' }}>{`${n} / ${total}`}</Text> : null}
        <Html html={ch.data.html} onRef={openVerseRef} />
        <View style={[styles.nav, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          {n > 1 ? <Button title={t('prev')} kind="soft" small icon={rtl ? 'right' : 'left'} onPress={() => go(n - 1)} /> : <View />}
          {total && n < total ? <Button title={t('next')} kind="soft" small icon={rtl ? 'left' : 'right'} onPress={() => go(n + 1)} /> : <View />}
        </View>
      </ScrollView>
      </ReadingSurface>
    </>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 18, paddingBottom: 60 },
  title: { fontSize: 22, fontWeight: '800', marginBottom: 4 },
  nav: { justifyContent: 'space-between', marginTop: 24 },
});
