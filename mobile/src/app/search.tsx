// Search the whole Bible text (Arabic or English), or the pastors' explanations.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Chip, Field, Segmented, wide } from '@/components/ui';
import { authorName, bookById, searchBible, searchExplanations, type SearchHit } from '@/engine';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { focusPassage, useApp } from '@/lib/store';

type Mode = 'bible' | 'explanations';
type Hit = SearchHit | { author: string; book: string; chapter: number; score: number };

export default function SearchScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const readLang = useApp((s) => s.prefs.readLang);
  const [q, setQ] = useState('');
  const [mode, setMode] = useState<Mode>('bible');
  const [testament, setTestament] = useState<string | null>(null);
  const [hits, setHits] = useState<Hit[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) return;
    let live = true;
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        if (mode === 'bible') {
          const r = await searchBible(query, readLang, testament, 300);
          if (live) { setHits(r.results); setTotal(r.total); }
        } else {
          const r = await searchExplanations(query, /[؀-ۿ]/.test(query) ? 'ar' : readLang, 30);
          if (live) { setHits(r); setTotal(r.length); }
        }
      } catch {
        if (live) { setHits([]); setTotal(0); }
      } finally {
        if (live) { setBusy(false); setDone(true); }
      }
    }, 350);
    return () => { live = false; clearTimeout(timer); };
  }, [q, mode, testament, readLang]);

  // fewer than two letters: nothing to show (earlier results are kept for when the query comes back)
  const active = q.trim().length >= 2;
  const shown = active ? hits : [];
  const rtl = lang === 'ar';
  const modes = [{ value: 'bible' as Mode, label: t('inBible') }, { value: 'explanations' as Mode, label: t('inExplanations') }];

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <View style={[styles.top, wide]}>
        <Field value={q} onChangeText={setQ} placeholder={t('searchPh')} autoFocus returnKeyType="search" clearButtonMode="while-editing" />
        <Segmented value={mode} onChange={setMode} options={rtl ? [...modes].reverse() : modes} />
        {mode === 'bible' ? (
          <View style={[styles.chips, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Chip label={t('all')} active={!testament} onPress={() => setTestament(null)} />
            <Chip label={t('ot')} active={testament === 'OT'} onPress={() => setTestament('OT')} />
            <Chip label={t('nt')} active={testament === 'NT'} onPress={() => setTestament('NT')} />
          </View>
        ) : null}
        <Text style={{ color: c.muted, fontSize: 13, textAlign: rtl ? 'right' : 'left' }}>{active && busy ? t('loading') : active && done ? t('results', { n: total }) : t('searchHint')}</Text>
      </View>
      {active && busy && !hits.length ? <ActivityIndicator color={c.tint} style={{ marginTop: 30 }} /> : null}
      <FlatList
        data={shown}
        keyExtractor={(h, i) => `${h.book}${h.chapter}${'verse' in h ? h.verse : ''}${'author' in h ? h.author : ''}${i}`}
        contentContainerStyle={[styles.pad, wide]}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={active && done && !busy ? <Text style={[styles.empty, { color: c.muted }]}>{t('noResults')}</Text> : undefined}
        renderItem={({ item: h }) => {
          const bk = bookById(h.book);
          if ('verse' in h) {
            const ar = /[؀-ۿ]/.test(h.text);
            return (
              <Pressable onPress={() => { focusPassage(h.book, h.chapter, h.verse); router.navigate('/bible'); }} style={({ pressed }) => [styles.item, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}>
                <Text style={[styles.ref, { color: c.tint, textAlign: rtl ? 'right' : 'left' }]}>{`${bk ? bk[lang] : h.book} ${h.chapter}:${h.verse}`}</Text>
                <Text style={{ color: c.text, fontSize: 16, lineHeight: ar ? 28 : 23, textAlign: ar ? 'right' : 'left', fontFamily: ar ? 'Amiri_400Regular' : 'CrimsonPro_400Regular' }}>{h.text}</Text>
              </Pressable>
            );
          }
          return (
            <Pressable onPress={() => router.push({ pathname: '/explain/[book]/[chapter]', params: { book: h.book, chapter: String(h.chapter) } })} style={({ pressed }) => [styles.item, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}>
              <Text style={[styles.ref, { color: c.tint, textAlign: rtl ? 'right' : 'left' }]}>{`${bk ? bk[lang] : h.book} ${h.chapter === 0 ? t('bookIntro') : h.chapter}`}</Text>
              <Text style={{ color: c.muted, textAlign: rtl ? 'right' : 'left' }}>{authorName(h.author, lang)}</Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { padding: 16, gap: 10 },
  chips: { gap: 8, flexWrap: 'wrap' },
  pad: { paddingHorizontal: 16, paddingBottom: 48, gap: 8 },
  item: { padding: 14, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, gap: 4 },
  ref: { fontSize: 14, fontWeight: '800' },
  empty: { textAlign: 'center', marginTop: 30 },
});
