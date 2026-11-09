// Learning verses by heart: the reader's saved verses (bookmarks, highlights, notes); the one chosen is shown with
// more of its words hidden at each level (1: one word in four … 4: every word). A hidden word shows when tapped, and
// "I know it" marks the verse memorized (kept on this phone).
import { Text } from '@/components/ScaledText';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, Empty, Loading, wide } from '@/components/ui';
import { bookById, getBooks, loadChapter } from '@/engine';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { hiddenAt } from '@/lib/memorize';
import { useApp } from '@/lib/store';
import { bibleFont } from '@/lib/theme';
import type { Lang } from '@/lib/types';

const KEY = 'agape.memorized';
interface Pick { key: string; book: string; chapter: number; verse: number }

export default function MemorizeScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const readLang = useApp((s) => s.prefs.readLang);
  const marks = useApp((s) => s.marks);
  const order = useMemo(() => new Map(getBooks().map((b, i) => [b.id, i])), []);
  const verses: Pick[] = useMemo(
    () =>
      Object.keys(marks)
        .map((key) => {
          const [book, ch, v] = key.split(':');
          return { key, book, chapter: Number(ch), verse: Number(v) };
        })
        .sort((a, b) => (order.get(a.book) ?? 0) - (order.get(b.book) ?? 0) || a.chapter - b.chapter || a.verse - b.verse),
    [marks, order],
  );
  const [known, setKnown] = useState<Record<string, number>>({});
  useEffect(() => {
    void AsyncStorage.getItem(KEY)
      .then((v) => {
        const parsed = v ? JSON.parse(v) : {};
        if (parsed && typeof parsed === 'object') setKnown(parsed);
      })
      .catch(() => undefined);
  }, []);
  const markKnown = (key: string) => {
    const next = { ...known, [key]: Date.now() };
    setKnown(next);
    void AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => undefined);
  };
  const [open, setOpen] = useState<Pick | null>(null);
  const name = (b: string) => bookById(b)?.[lang] || b;

  if (open) return <Practice item={open} lang={readLang} title={`${name(open.book)} ${open.chapter}:${open.verse}`} known={Boolean(known[open.key])} onKnown={() => markKnown(open.key)} onBack={() => setOpen(null)} />;
  if (!verses.length) return <View style={{ flex: 1, backgroundColor: c.bg }}><Empty text={t('noMemorize')} /></View>;
  return (
    <FlatList
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.pad, wide]}
      data={verses}
      keyExtractor={(x) => x.key}
      ListHeaderComponent={<Text style={[styles.hint, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('memorizeHint')}</Text>}
      renderItem={({ item }) => (
        <Pressable onPress={() => setOpen(item)} accessibilityRole="button" style={({ pressed }) => [styles.row, { backgroundColor: c.card, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row', opacity: pressed ? 0.75 : 1 }]}>
          <Icon name={known[item.key] ? 'check' : 'memorize'} color={known[item.key] ? '#2f7d4a' : c.tint} size={20} />
          <Text style={[styles.rowText, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{`${name(item.book)} ${item.chapter}:${item.verse}`}</Text>
          {known[item.key] ? <Text style={{ color: '#2f7d4a', fontSize: 12, fontWeight: '700' }}>{t('memorized')}</Text> : null}
          <Icon name={rtl ? 'left' : 'right'} color={c.muted} size={14} />
        </Pressable>
      )}
    />
  );
}

function Practice({ item, lang, title, known, onKnown, onBack }: { item: Pick; lang: Lang; title: string; known: boolean; onKnown: () => void; onBack: () => void }) {
  const c = useTheme();
  const t = useT();
  const ui = useLang();
  const rtl = ui === 'ar';
  const { data, loading } = useAsync(() => loadChapter(item.book, item.chapter), [item.book, item.chapter]);
  const [level, setLevel] = useState(0);
  const [shown, setShown] = useState<Set<number>>(new Set());
  const v = data && data.chapter === item.chapter ? data.verses[item.verse - 1] : null;
  if (loading || !v) return <Loading />;
  const text = lang === 'ar' ? v.ar : v.en;
  const words = text.split(/\s+/).filter(Boolean);
  const ar = lang === 'ar';
  const font = bibleFont(ar);
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.pad, wide]}>
      <Pressable onPress={onBack} accessibilityRole="button" hitSlop={8} style={[styles.back, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Icon name={rtl ? 'right' : 'left'} color={c.tint} size={16} />
        <Text style={{ color: c.tint, fontWeight: '700' }}>{t('memorize')}</Text>
      </Pressable>
      <Text style={[styles.title, { color: c.tint }]}>{title}</Text>
      <Text style={[styles.level, { color: c.muted }]}>{t('memLevel', { n: level })}</Text>
      <View style={[styles.words, { flexDirection: ar ? 'row-reverse' : 'row', backgroundColor: c.card, borderColor: c.border }]}>
        {words.map((w, i) => {
          const hide = hiddenAt(i, level) && !shown.has(i);
          return (
            <Pressable key={i} disabled={!hide} onPress={() => setShown(new Set(shown).add(i))} accessibilityRole={hide ? 'button' : 'text'}>
              <Text style={{ fontFamily: font, fontSize: 22, lineHeight: ar ? 40 : 34, color: hide ? 'transparent' : c.text, backgroundColor: hide ? c.chip : 'transparent', borderRadius: 6, overflow: 'hidden' }}>{w}</Text>
            </Pressable>
          );
        })}
      </View>
      {level > 0 ? <Text style={[styles.hint, { color: c.muted, textAlign: 'center' }]}>{t('tapReveal')}</Text> : null}
      <View style={styles.btns}>
        {level < 4 ? (
          <Button
            title={t('hideMore')}
            icon="eye"
            onPress={() => {
              setLevel(level + 1);
              setShown(new Set());
            }}
          />
        ) : null}
        {level > 0 ? (
          <Button
            title={t('showAll')}
            kind="soft"
            onPress={() => {
              setLevel(0);
              setShown(new Set());
            }}
          />
        ) : null}
        <Button title={known ? t('memorized') : t('knowIt')} icon="check" kind="ghost" onPress={onKnown} disabled={known} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 16, paddingBottom: 48, gap: 8 },
  hint: { fontSize: 14, lineHeight: 21, marginBottom: 8 },
  row: { alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  rowText: { flex: 1, fontSize: 16, fontWeight: '600' },
  back: { alignItems: 'center', gap: 6, marginBottom: 6 },
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  level: { fontSize: 13, textAlign: 'center', marginBottom: 6 },
  words: { flexWrap: 'wrap', gap: 6, padding: 16, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, justifyContent: 'center' },
  btns: { gap: 10, marginTop: 14 },
});
