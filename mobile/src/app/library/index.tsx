// The church library: categories of books (st-takla.org in Arabic, st-takla.org and the Fathers in English).
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Chip, ChipRow, ErrorView, Field, Loading, Segmented, wide } from '@/components/ui';
import { getJSON } from '@/lib/api';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import type { Lang, LibraryCatalog } from '@/lib/types';
import { useApp } from '@/lib/store';

/** The letter on a book's little cover: the title's first word that says something. */
const firstLetter = (title: string) => {
  const words = title.replace(/^(the|a|an)\s+/i, '').replace(/^(كتاب|سفر)\s+/, '');
  return (words.match(/[\p{L}]/u) || ['•'])[0].toUpperCase();
};
const fold = (s: string) => s.toLowerCase().replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

export default function LibraryScreen() {
  const c = useTheme();
  const t = useT();
  const ui = useLang();
  const readLang = useApp((s) => s.prefs.readLang);
  const [lang, setLang] = useState<Lang>(readLang);
  const [cat, setCat] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const { data, error, loading, reload } = useAsync(() => getJSON<LibraryCatalog>(`library/${lang}/catalog.json`), [lang]);
  const rtl = lang === 'ar';

  const sections = useMemo(() => {
    if (!data) return [];
    const f = fold(q.trim());
    const out: { title: string; data: { id: string; t: string; a?: string; n?: number }[] }[] = [];
    for (const k of data.categories) {
      if (cat && k.id !== cat) continue;
      for (const s of k.sections) {
        const books = s.books
          .map((id) => ({ id, t: data.books?.[id]?.t || id, a: data.books?.[id]?.a, n: data.books?.[id]?.chapters }))
          .filter((b) => !f || fold(`${b.t} ${b.a || ''}`).includes(f));
        if (books.length) out.push({ title: [cat ? '' : k.title, s.title].filter(Boolean).join(' · '), data: books });
      }
    }
    return out;
  }, [data, cat, q]);

  const note = cat ? data?.categories.find((k) => k.id === cat)?.note : '';

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <View style={[styles.top, wide]}>
        <Segmented value={lang} onChange={(v) => { setLang(v); setCat(null); }} options={[{ value: 'ar' as Lang, label: 'العربية' }, { value: 'en' as Lang, label: 'English' }]} />
        <Field value={q} onChangeText={setQ} placeholder={t('filterPh')} clearButtonMode="while-editing" style={{ textAlign: rtl ? 'right' : 'left' }} />
        {data ? (
          <ChipRow>
            <Chip label={t('all')} active={!cat} onPress={() => setCat(null)} />
            {data.categories.map((k) => <Chip key={k.id} label={k.title} active={cat === k.id} onPress={() => setCat(k.id)} />)}
          </ChipRow>
        ) : null}
      </View>
      {loading && !data ? <Loading /> : error && !data ? <ErrorView error={error} onRetry={reload} /> : (
        <SectionList
          sections={sections}
          keyExtractor={(b) => b.id}
          contentContainerStyle={[styles.pad, wide]}
          keyboardShouldPersistTaps="handled"
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={
            <View>
              <Text style={[styles.intro, { color: c.muted, textAlign: ui === 'ar' ? 'right' : 'left' }]}>{t('libraryIntro')}</Text>
              {note ? <Text style={[styles.note, { color: c.text, backgroundColor: c.chip, textAlign: rtl ? 'right' : 'left' }]}>{note}</Text> : null}
            </View>
          }
          ListEmptyComponent={<Text style={[styles.intro, { color: c.muted, textAlign: 'center' }]}>{t('noResults')}</Text>}
          renderSectionHeader={({ section }) => (section.title ? <Text style={[styles.head, { color: c.tint, textAlign: rtl ? 'right' : 'left' }]}>{section.title}</Text> : null)}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push({ pathname: '/library/[id]', params: { id: item.id, lang } })}
              style={({ pressed }) => [styles.item, { backgroundColor: c.card, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row', opacity: pressed ? 0.7 : 1 }]}>
              <View style={[styles.cover, { backgroundColor: c.chip, borderColor: c.gold }]}>
                <Text style={[styles.coverLetter, { color: c.tint }]}>{firstLetter(item.t)}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={[styles.title, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{item.t}</Text>
                {item.a || item.n ? (
                  <Text style={{ color: c.muted, fontSize: 13, textAlign: rtl ? 'right' : 'left' }}>
                    {[item.a, item.n ? t('nChapters', { n: item.n }) : ''].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
              </View>
              <Icon name={rtl ? 'left' : 'right'} color={c.muted} size={14} />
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
  pad: { paddingHorizontal: 16, paddingBottom: 48 },
  intro: { fontSize: 13, lineHeight: 19, marginVertical: 6 },
  head: { fontSize: 15, fontWeight: '800', marginTop: 16, marginBottom: 8 },
  note: { fontSize: 13, lineHeight: 19, padding: 12, borderRadius: 12, overflow: 'hidden', marginVertical: 6 },
  cover: { width: 40, height: 54, borderRadius: 6, borderLeftWidth: 3, alignItems: 'center', justifyContent: 'center' },
  coverLetter: { fontSize: 20, fontWeight: '800' },
  item: { alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, marginBottom: 8 },
  title: { fontSize: 16, fontWeight: '600' },
});
