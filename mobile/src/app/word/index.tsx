// Find a Hebrew or Greek word: by the English word the King James uses for it, or by its Strong's number.
import { Text } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { memo, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Field, Loading, wide } from '@/components/ui';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { loadEnglishWords, loadLexEntry, wordId } from '@/lib/study';

export default function WordSearchScreen() {
  const p = useLocalSearchParams<{ q?: string }>();
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const align = lang === 'ar' ? 'right' : 'left';
  const [q, setQ] = useState(typeof p.q === 'string' ? p.q : '');
  const english = useAsync(() => loadEnglishWords(), []);
  const found = useMemo(() => {
    const text = q.trim().toLowerCase();
    if (!text) return [];
    const number = wordId(text);
    if (number) return /^[hg]/.test(text) ? [`${number.kind}${number.n}`] : [`H${number.n}`, `G${number.n}`];
    return english.data?.[text] || [];
  }, [q, english.data]);

  return (
    <>
      <Stack.Screen options={{ title: t('wordStudy') }} />
      <FlatList
        style={{ backgroundColor: c.bg }}
        contentContainerStyle={[styles.pad, wide]}
        data={found}
        keyExtractor={(id) => id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.top}>
            <Field value={q} onChangeText={setQ} placeholder={t('wdSearchPh')} autoCapitalize="none" autoCorrect={false} clearButtonMode="while-editing" style={{ textAlign: 'left', writingDirection: 'ltr' }} />
            {!q.trim() ? <Text style={[styles.hint, { color: c.muted, textAlign: align }]}>{t('wdHint')}</Text> : null}
          </View>
        }
        ListEmptyComponent={q.trim() ? english.loading ? <Loading /> : <Text style={[styles.hint, { color: c.muted, textAlign: 'center' }]}>{t('wdNone')}</Text> : null}
        renderItem={({ item }) => <FoundWord id={item} />}
      />
    </>
  );
}

const FoundWord = memo(function FoundWord({ id }: { id: string }) {
  const c = useTheme();
  const lang = useLang();
  const w = wordId(id);
  const { data } = useAsync(() => (w ? loadLexEntry(w.kind, w.n) : Promise.resolve(null)), [id]);
  if (!data) return null;
  return (
    <Pressable onPress={() => router.push({ pathname: '/word/[id]', params: { id } })} accessibilityRole="button" style={({ pressed }) => [styles.row, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}>
      <View style={styles.flex}>
        <View style={styles.line}>
          <Text style={[styles.word, { color: c.tint }]}>{data.w || data.x}</Text>
          {data.w ? <Text style={{ color: c.text, fontSize: 14 }}>{data.x}</Text> : null}
          <Text style={{ color: c.muted, fontSize: 12 }}>{id}</Text>
        </View>
        <Text numberOfLines={3} style={[styles.meaning, { color: c.muted }]}>{data.d}</Text>
      </View>
      <Icon name={lang === 'ar' ? 'left' : 'right'} size={13} color={c.muted} />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: 16, paddingBottom: 56 },
  top: { gap: 10, marginBottom: 12 },
  hint: { fontSize: 14, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginBottom: 8 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' },
  word: { fontSize: 20, fontWeight: '700' },
  meaning: { fontSize: 14, lineHeight: 20, marginTop: 4, textAlign: 'left', writingDirection: 'ltr' },
});
