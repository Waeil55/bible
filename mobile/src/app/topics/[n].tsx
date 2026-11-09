// One topic: its headings (English, as Nave wrote them) and every verse under them, in the language being read.
import { Text } from '@/components/ScaledText';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, StyleSheet } from 'react-native';

import { Empty, Loading, wide } from '@/components/ui';
import { VerseRef } from '@/components/VerseRef';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { loadTopic, loadTopicsIndex } from '@/lib/study';

type Row = { k: 'text'; t: string } | { k: 'ref'; id: string };

export default function TopicScreen() {
  const p = useLocalSearchParams<{ n: string }>();
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const n = Number(p.n);
  const index = useAsync(() => loadTopicsIndex(), []);
  const topic = useAsync(() => loadTopic(n), [n]);
  const name = index.data?.names[n] || '';
  const featured = index.data?.featured.find(([x]) => x === n);
  const title = lang === 'ar' && featured ? featured[1] : name;

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    for (const line of topic.data || []) {
      for (const piece of line) out.push(piece.startsWith('#') ? { k: 'ref', id: piece.slice(1) } : { k: 'text', t: piece });
    }
    return out;
  }, [topic.data]);

  if (topic.loading && !topic.data) return <Loading />;
  if (!topic.data) return <Empty text={t('noResults')} />;

  return (
    <>
      <Stack.Screen options={{ title }} />
      <FlatList
        style={{ backgroundColor: c.bg }}
        contentContainerStyle={[styles.pad, wide]}
        data={rows}
        keyExtractor={(r, i) => `${r.k}-${i}`}
        ListHeaderComponent={<Text style={[styles.title, { color: c.text, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{title}</Text>}
        renderItem={({ item }) => (item.k === 'ref' ? <VerseRef id={item.id} /> : <Text style={[styles.head, { color: c.tint }]}>{item.t}</Text>)}
        initialNumToRender={10}
        windowSize={7}
      />
    </>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 16, paddingBottom: 56 },
  title: { fontSize: 26, fontWeight: '800', marginBottom: 8 },
  head: { fontSize: 15, fontWeight: '700', marginTop: 12, marginBottom: 8, lineHeight: 22, textAlign: 'left', writingDirection: 'ltr' },
});
