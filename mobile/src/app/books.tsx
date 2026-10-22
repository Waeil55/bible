// Book and chapter picker.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Segmented, wide } from '@/components/ui';
import { getBooks } from '@/engine';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { noteChapterOpened, useApp } from '@/lib/store';
import type { Book, Testament } from '@/lib/types';

export default function BooksScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const last = useApp((s) => s.history.last);
  const read = useApp((s) => s.history.read);
  const books = getBooks();
  const current = books.find((b) => b.id === last.book);
  const [testament, setTestament] = useState<Testament>(current?.testament || 'OT');
  const [open, setOpen] = useState<string | null>(last.book);
  const shown = useMemo(() => books.filter((b) => b.testament === testament), [books, testament]);
  const options: { value: Testament; label: string }[] = [
    { value: 'OT', label: t('ot') },
    ...(books.some((b) => b.testament === 'DC') ? [{ value: 'DC' as Testament, label: t('dc') }] : []),
    { value: 'NT', label: t('nt') },
  ];

  const pick = (b: Book, ch: number) => {
    noteChapterOpened(b.id, ch);
    router.back();
  };

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <View style={styles.top}>
        <Segmented value={testament} options={lang === 'ar' ? [...options].reverse() : options} onChange={setTestament} />
      </View>
      <FlatList
        data={shown}
        keyExtractor={(b) => b.id}
        contentContainerStyle={[styles.pad, wide]}
        renderItem={({ item: b }) => {
          const isOpen = open === b.id;
          const readCount = Array.from({ length: b.chapters }, (_, i) => read[`${b.id}:${i + 1}`]).filter(Boolean).length;
          return (
            <View style={[styles.book, { backgroundColor: c.card, borderColor: c.border }]}>
              <Pressable onPress={() => setOpen(isOpen ? null : b.id)} style={[styles.bookRow, { flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
                <Text style={[styles.bookName, { color: b.id === last.book ? c.tint : c.text }]}>{b[lang]}</Text>
                <Text style={{ color: c.muted, fontSize: 13 }}>{readCount ? `${readCount}/${b.chapters}` : b.chapters}</Text>
              </Pressable>
              {isOpen ? (
                <View style={[styles.grid, { flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
                  {Array.from({ length: b.chapters }, (_, i) => i + 1).map((ch) => {
                    const here = b.id === last.book && ch === last.chapter;
                    const done = !!read[`${b.id}:${ch}`];
                    return (
                      <Pressable key={ch} onPress={() => pick(b, ch)} style={[styles.ch, { backgroundColor: here ? c.tint : done ? c.chip : 'transparent', borderColor: c.border }]} accessibilityLabel={`${b[lang]} ${ch}`}>
                        <Text style={{ color: here ? (c.dark ? '#18130e' : '#fff') : c.text, fontWeight: here ? '800' : '500' }}>{ch}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { padding: 12 },
  pad: { paddingHorizontal: 12, paddingBottom: 40, gap: 8 },
  book: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  bookRow: { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14 },
  bookName: { fontSize: 17, fontWeight: '600' },
  grid: { flexWrap: 'wrap', gap: 8, paddingHorizontal: 12, paddingBottom: 14 },
  ch: { width: 46, height: 42, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
