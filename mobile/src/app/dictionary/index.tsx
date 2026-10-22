// The Bible dictionary: st-takla's Arabic dictionary, or Easton's in English. Browse by letter or search.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { ErrorView, Field, Loading, Segmented, wide } from '@/components/ui';
import { getJSON } from '@/lib/api';
import { useAsync, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';
import type { DictionaryIndex, Lang } from '@/lib/types';

// the same normalising as the website's dictionary (public/dictionary.js)
function norm(s: string, lang: Lang) {
  if (lang === 'ar') {
    return s.replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[^ء-ي0-9]+/g, ' ').trim();
  }
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

type Row = DictionaryIndex['rows'][number];

function search(d: DictionaryIndex, keys: string[][], q: string): Row[] {
  const n = norm(q, d.lang);
  if (!n) return [];
  const qs = d.lang === 'ar' && n.startsWith('ال') && n.length > 3 ? [n, n.slice(2)] : [n];
  const out: [number, number, number][] = [];
  d.rows.forEach((r, i) => {
    let best = 9;
    for (const k of keys[i]) for (const x of qs) {
      const s = k === x ? 0 : k.startsWith(x) ? 1 : (' ' + k).includes(' ' + x) ? 2 : k.includes(x) ? 3 : 9;
      if (s < best) best = s;
    }
    if (best < 9) out.push([best, r[1].length, i]);
  });
  out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return out.slice(0, 80).map((x) => d.rows[x[2]]);
}

export default function DictionaryScreen() {
  const c = useTheme();
  const t = useT();
  const readLang = useApp((s) => s.prefs.readLang);
  const [lang, setLang] = useState<Lang>(readLang);
  const [letter, setLetter] = useState(0);
  const [q, setQ] = useState('');
  const { data, error, loading, reload } = useAsync(() => getJSON<DictionaryIndex>(`dictionary/${lang}.json`), [lang]);
  const keys = useMemo(() => (data ? data.rows.map((r) => r[2].split('|').map((k) => k.replace(/^!/, ''))) : []), [data]);
  const rows = useMemo(() => (!data ? [] : q.trim() ? search(data, keys, q) : data.rows.filter((r) => r[3] === letter)), [data, keys, q, letter]);
  const rtl = lang === 'ar';

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <View style={[styles.top, wide]}>
        <Segmented value={lang} onChange={(v) => { setLang(v); setLetter(0); setQ(''); }} options={[{ value: 'ar' as Lang, label: 'العربية' }, { value: 'en' as Lang, label: 'English' }]} />
        <Field value={q} onChangeText={setQ} placeholder={t('dictPh')} autoCapitalize="none" autoCorrect={false} clearButtonMode="while-editing" style={{ textAlign: rtl ? 'right' : 'left' }} />
        {data && !q.trim() ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.letters, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            {data.letters.map((l, i) => (
              <Pressable key={l} onPress={() => setLetter(i)} style={[styles.letter, { backgroundColor: i === letter ? c.tint : c.chip }]} accessibilityLabel={l}>
                <Text style={{ color: i === letter ? '#fff' : c.text, fontSize: 17, fontWeight: '700' }}>{l}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        {data ? <Text style={{ color: c.muted, fontSize: 13, textAlign: rtl ? 'right' : 'left' }}>{`${data.name} · ${t('entries', { n: q.trim() ? rows.length : data.count })}`}</Text> : null}
      </View>
      {loading && !data ? <Loading /> : error && !data ? <ErrorView error={error} onRetry={reload} /> : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r[0]}
          contentContainerStyle={[styles.pad, wide]}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={30}
          ListEmptyComponent={<Text style={{ color: c.muted, textAlign: 'center', marginTop: 24 }}>{t('noResults')}</Text>}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push({ pathname: '/dictionary/[id]', params: { id: item[0], lang } })}
              style={({ pressed }) => [styles.item, { borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row', opacity: pressed ? 0.6 : 1 }]}>
              <Text style={[styles.flex, { color: c.text, fontSize: 17, textAlign: rtl ? 'right' : 'left', fontFamily: rtl ? 'Amiri_400Regular' : 'CrimsonPro_400Regular' }]}>{item[1]}</Text>
              <Icon name={rtl ? 'left' : 'right'} color={c.muted} size={13} />
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { padding: 16, paddingBottom: 6, gap: 10 },
  letters: { gap: 6, paddingVertical: 2 },
  letter: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  pad: { paddingHorizontal: 16, paddingBottom: 48 },
  item: { alignItems: 'center', gap: 10, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
});
