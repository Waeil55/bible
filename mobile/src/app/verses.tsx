// Verses found by the helper's AI, each with why it was chosen; a tap opens it in the Bible.
//   ?kind=related&book=…&chapter=…&verse=…   the verses most closely related to one verse
//   ?kind=meaning&q=…                         the verses about what the reader described in their own words
import { Text } from '@/components/ScaledText';
import { Stack, useLocalSearchParams } from 'expo-router';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Empty, ErrorView, Loading, wide } from '@/components/ui';
import { bookById, relatedVerses, versesByMeaning, type FoundVerse } from '@/engine';
import { aiAllowed } from '@/lib/consent';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { bibleFont } from '@/lib/theme';
import { openPassage } from '@/lib/refs';

export default function VersesScreen() {
  const p = useLocalSearchParams<{ kind?: string; book?: string; chapter?: string; verse?: string; q?: string }>();
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const related = p.kind !== 'meaning';
  const bk = p.book ? bookById(p.book) : null;
  const ref = bk ? `${bk[lang]} ${p.chapter}:${p.verse}` : '';
  const found = useAsync(async (): Promise<FoundVerse[]> => {
    const ok = await aiAllowed({ title: t('aiTitle'), body: t('aiBody'), allow: t('aiAllow'), deny: t('aiDeny') });
    if (!ok) throw new Error(t('needsAi'));
    return related ? relatedVerses(String(p.book), Number(p.chapter), Number(p.verse), lang) : versesByMeaning(String(p.q || ''), lang);
  }, [p.kind, p.book, p.chapter, p.verse, p.q, lang]);
  const title = related ? t('relatedVerses') : t('byMeaning');

  return (
    <>
      <Stack.Screen options={{ title }} />
      {found.loading ? (
        <Loading label={t('stepSearch')} />
      ) : found.error ? (
        <ErrorView error={found.error} onRetry={found.reload} />
      ) : (
        <FlatList
          style={{ backgroundColor: c.bg }}
          contentContainerStyle={[styles.pad, wide]}
          data={found.data || []}
          keyExtractor={(v) => `${v.book}.${v.chapter}.${v.verse}`}
          ListHeaderComponent={<Text style={[styles.head, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{related ? t('relatedTo', { r: ref }) : t('versesFor', { q: String(p.q || '') })}</Text>}
          ListEmptyComponent={<Empty text={t('noVersesFound')} />}
          renderItem={({ item: v }) => {
            const b = bookById(v.book);
            const ar = /[؀-ۿ]/.test(v.text);
            return (
              <Pressable onPress={() => openPassage(v.book, v.chapter, v.verse)} accessibilityRole="button" style={({ pressed }) => [styles.card, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.75 : 1 }]}>
                <View style={[styles.refRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <Text style={[styles.ref, { color: c.tint }]}>{`${b ? b[lang] : v.book} ${v.chapter}:${v.verse}`}</Text>
                  <Icon name={rtl ? 'left' : 'right'} color={c.muted} size={14} />
                </View>
                <Text selectable style={[styles.text, { color: c.text, textAlign: ar ? 'right' : 'left', writingDirection: ar ? 'rtl' : 'ltr', fontFamily: bibleFont(ar), lineHeight: ar ? 30 : 25 }]}>{v.text}</Text>
                {v.why ? <Text selectable style={[styles.why, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{v.why}</Text> : null}
              </Pressable>
            );
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 16, paddingBottom: 40, gap: 10 },
  head: { fontSize: 14, fontWeight: '700', marginBottom: 4 },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 6 },
  refRow: { alignItems: 'center', justifyContent: 'space-between' },
  ref: { fontSize: 15, fontWeight: '800' },
  text: { fontSize: 18 },
  why: { fontSize: 13, lineHeight: 19 },
});
