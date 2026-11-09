// Bookmarks, highlights and notes.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, SectionList, Share, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Empty, wide } from '@/components/ui';
import { bookById, getBooks } from '@/engine';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { focusPassage, setMark, useApp, type Mark } from '@/lib/store';

interface Item { key: string; book: string; chapter: number; verse: number; mark: Mark; what: 'bm' | 'hl' | 'note' }

export default function SavedScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const marks = useApp((s) => s.marks);
  const order = useMemo(() => new Map(getBooks().map((b, i) => [b.id, i])), []);
  const sections = useMemo(() => {
    const all = Object.entries(marks).map(([key, mark]) => {
      const [book, ch, v] = key.split(':');
      return { key, book, chapter: Number(ch), verse: Number(v), mark };
    }).sort((a, b) => (order.get(a.book) ?? 0) - (order.get(b.book) ?? 0) || a.chapter - b.chapter || a.verse - b.verse);
    const pick = (what: Item['what']) => all.filter((x) => (what === 'bm' ? x.mark.bm : what === 'hl' ? x.mark.hl : x.mark.note)).map((x) => ({ ...x, what }));
    return [
      { title: t('bookmarks'), data: pick('bm') },
      { title: t('notes'), data: pick('note') },
      { title: t('highlights'), data: pick('hl') },
    ].filter((s) => s.data.length);
  }, [marks, order, t]);

  if (!sections.length) return <View style={{ flex: 1, backgroundColor: c.bg }}><Empty text={t('nothingSaved')} /></View>;
  const rtl = lang === 'ar';

  // everything saved as one text: bookmarks, notes and highlights with their references
  const shareAll = () => {
    const name = (b: string) => bookById(b)?.[lang] || b;
    const text = sections
      .map((s) => [s.title, ...s.data.map((x) => `${name(x.book)} ${x.chapter}:${x.verse}${x.what === 'note' && x.mark.note ? ` — ${x.mark.note}` : ''}`)].join('\n'))
      .join('\n\n');
    void Share.share({ message: text }).catch(() => undefined);
  };

  return (
    <SectionList
      ListHeaderComponent={
        <Pressable onPress={shareAll} accessibilityRole="button" style={[styles.shareAll, { backgroundColor: c.chip, alignSelf: rtl ? 'flex-end' : 'flex-start', flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Icon name="share" color={c.tint} size={16} />
          <Text style={{ color: c.tint, fontWeight: '700' }}>{t('shareAll')}</Text>
        </Pressable>
      }
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.pad, wide]}
      sections={sections}
      keyExtractor={(x) => x.what + x.key}
      renderSectionHeader={({ section }) => <Text style={[styles.head, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{section.title}</Text>}
      renderItem={({ item }) => {
        const bk = bookById(item.book);
        return (
          <View style={[styles.item, { backgroundColor: item.what === 'hl' && item.mark.hl ? c.highlight[item.mark.hl] : c.card, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Pressable style={styles.flex} onPress={() => { focusPassage(item.book, item.chapter, item.verse); router.navigate('/bible'); }}>
              <Text style={[styles.ref, { color: c.tint, textAlign: rtl ? 'right' : 'left' }]}>{`${bk ? bk[lang] : item.book} ${item.chapter}:${item.verse}`}</Text>
              {item.what === 'note' && item.mark.note ? <Text style={[styles.note, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{item.mark.note}</Text> : null}
            </Pressable>
            <Pressable onPress={() => setMark(item.key, item.what === 'bm' ? { bm: false } : item.what === 'hl' ? { hl: null } : { note: null })} hitSlop={10} accessibilityLabel={t('delete')}>
              <Icon name="trash" color={c.muted} size={18} />
            </Pressable>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  shareAll: { alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 14, marginBottom: 4 },
  pad: { padding: 16, paddingBottom: 48 },
  flex: { flex: 1 },
  head: { fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 18, marginBottom: 8 },
  item: { alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, marginBottom: 8 },
  ref: { fontSize: 16, fontWeight: '700' },
  note: { fontSize: 15, marginTop: 4, lineHeight: 21 },
});
