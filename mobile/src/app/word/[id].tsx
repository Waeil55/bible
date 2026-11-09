// One Hebrew or Greek word: what it means (Strong's dictionary, 1890), how the King James translates it, and where it appears.
import { Text } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { Chip, ChipRow, Empty, Loading, SectionTitle, wide } from '@/components/ui';
import { VerseRef } from '@/components/VerseRef';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { loadLexEntry, loadWordUses, wordId } from '@/lib/study';

const USES_KEPT = 500; // tools/build-study.js keeps this many verses for a word

export default function WordScreen() {
  const p = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = rtl ? 'right' : 'left';
  const id = wordId(String(p.id));
  const kind = id?.kind || 'H';
  const n = id?.n || 0;
  const entry = useAsync(() => loadLexEntry(kind, n), [kind, n]);
  const uses = useAsync(() => loadWordUses(kind, n), [kind, n]);
  const e = entry.data;
  const name = `${kind}${n}`;

  if (entry.loading && !e) return <Loading />;
  if (!e) return <Empty text={t('wdNone')} />;

  const header = (
    <View style={styles.top}>
      <View style={[styles.hero, { backgroundColor: c.card, borderColor: c.border }]}>
        <Text style={[styles.word, { color: c.tint }]}>{e.w || e.x}</Text>
        {e.w ? <Text style={[styles.letters, { color: c.text }]}>{e.x}</Text> : null}
        {e.p ? <Text style={{ color: c.muted, fontSize: 14 }}>{t('wdPronounce')}: {e.p}</Text> : null}
        <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '700' }}>{name}</Text>
      </View>
      <SectionTitle>{t('wdMeaning')}</SectionTitle>
      <Text style={[styles.meaning, { color: c.text }]}>{e.d}</Text>
      {rtl ? <Text style={[styles.note, { color: c.muted, textAlign: align }]}>{t('wdEnglish')}</Text> : null}
      {uses.data?.r.length ? (
        <>
          <SectionTitle>{t('wdRenders')}</SectionTitle>
          <ChipRow>
            {uses.data.r.map(([w, times]) => <Chip key={w} label={`${w} · ${times}`} onPress={() => router.push({ pathname: '/word', params: { q: w } })} />)}
          </ChipRow>
        </>
      ) : e.k ? (
        <>
          <SectionTitle>{t('wdRenders')}</SectionTitle>
          <Text style={[styles.meaning, { color: c.text }]}>{e.k}</Text>
        </>
      ) : null}
      {e.s.length ? (
        <>
          <SectionTitle>{t('wdSeeAlso')}</SectionTitle>
          <View style={styles.see}>
            {e.s.map((other) => (
              <Pressable key={other} onPress={() => router.push({ pathname: '/word/[id]', params: { id: `${kind}${other}` } })} accessibilityRole="link" style={[styles.seeOne, { backgroundColor: c.chip }]}>
                <Text style={{ color: c.tint, fontWeight: '700' }}>{kind}{other}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
      {uses.data ? (
        <>
          <SectionTitle>{t('wdWhere', { n: uses.data.n })}</SectionTitle>
          {uses.data.v.length >= USES_KEPT ? <Text style={[styles.note, { color: c.muted, textAlign: align }]}>{t('wdFirst', { n: uses.data.v.length })}</Text> : null}
        </>
      ) : null}
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: `${e.w || e.x}` }} />
      <FlatList
        style={{ backgroundColor: c.bg }}
        contentContainerStyle={[styles.pad, wide]}
        data={uses.data?.v || []}
        keyExtractor={(r) => r}
        ListHeaderComponent={header}
        renderItem={({ item }) => <VerseRef id={item} />}
        initialNumToRender={8}
        windowSize={5}
      />
    </>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 16, paddingBottom: 56 },
  top: { gap: 8, marginBottom: 10 },
  hero: { alignItems: 'center', gap: 4, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 22, paddingHorizontal: 16 },
  word: { fontSize: 36, fontWeight: '700' },
  letters: { fontSize: 17, fontWeight: '600' },
  meaning: { fontSize: 16, lineHeight: 25, textAlign: 'left', writingDirection: 'ltr' },
  note: { fontSize: 12.5, lineHeight: 18 },
  see: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  seeOne: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14 },
});
