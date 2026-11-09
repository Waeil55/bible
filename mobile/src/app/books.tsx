// Going anywhere in the Bible: type a book or a reference ("يوحنا 3:16"), go back to something read lately, or choose a
// book from its group, then its chapter.
import { Text, TextInput } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Segmented, wide } from '@/components/ui';
import { bookById, getBooks } from '@/engine';
import { BOOK_GROUPS, findBooks, parseReference } from '@/lib/chapters';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { focusPassage, noteChapterOpened, useApp } from '@/lib/store';
import type { Book, Testament } from '@/lib/types';

const GAP = 10;

const chaptersRead = (b: Book, read: Record<string, unknown>) => Array.from({ length: b.chapters }, (_, i) => read[`${b.id}:${i + 1}`]).filter(Boolean).length;

function BookTile({ b, done, here, width, onOpen }: { b: Book; done: number; here: boolean; width: number; onOpen: (book: string) => void }) {
  const c = useTheme();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = rtl ? 'right' : 'left';
  return (
    <Pressable onPress={() => onOpen(b.id)} accessibilityRole="button" accessibilityLabel={b[lang]} style={({ pressed }) => [styles.book, { width, backgroundColor: here ? c.tint : c.card, borderColor: here ? c.tint : c.border, opacity: pressed ? 0.8 : 1 }]}>
      <Text numberOfLines={2} style={[styles.bookName, { color: here ? (c.dark ? '#18130e' : '#fff') : c.text, textAlign: align }]}>{b[lang]}</Text>
      <Text style={{ fontSize: 12, textAlign: align, color: here ? (c.dark ? '#18130e' : 'rgba(255,255,255,0.85)') : c.muted }}>{done ? `${done}/${b.chapters}` : String(b.chapters)}</Text>
      <View style={[styles.track, { backgroundColor: here ? 'rgba(255,255,255,0.25)' : c.chip }]}>
        {done ? <View style={[styles.fill, { width: `${Math.round((done / b.chapters) * 100)}%`, backgroundColor: here ? '#fff' : c.tint, alignSelf: rtl ? 'flex-end' : 'flex-start' }]} /> : null}
      </View>
    </Pressable>
  );
}

/** A view coming in from the side it belongs to, each time it appears. */
function SlideIn({ from, children }: { from: number; children: ReactNode }) {
  const [enter] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 200, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [enter]);
  return <Animated.View style={[styles.gap, { opacity: enter, transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>{children}</Animated.View>;
}

export default function BooksScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const row = rtl ? 'row-reverse' : 'row';
  const align = rtl ? 'right' : 'left';
  const { width } = useWindowDimensions();
  const last = useApp((s) => s.history.last);
  const recent = useApp((s) => s.history.chapters);
  const read = useApp((s) => s.history.read);
  const version = useApp((s) => s.prefs.version);
  const readLang = useApp((s) => s.prefs.readLang);
  const code = version || readLang;
  const books = getBooks();
  const current = bookById(last.book);
  const [testament, setTestament] = useState<Testament>(current?.testament || 'OT');
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const opened = open ? bookById(open) : null;
  const inner = Math.min(width, 760) - 32;
  const bookColumns = inner >= 560 ? 4 : 3;
  const bookWidth = (inner - GAP * (bookColumns - 1)) / bookColumns;

  const options: { value: Testament; label: string }[] = [
    { value: 'OT', label: t('ot') },
    ...(books.some((b) => b.testament === 'DC') ? [{ value: 'DC' as Testament, label: t('dcShort') }] : []),
    { value: 'NT', label: t('nt') },
  ];
  const lately = recent.filter((x) => bookById(x.book)).slice(0, 8);
  const reference = parseReference(q, books);
  const found = findBooks(q, books).slice(0, 8);
  const query = q.trim();

  const slideFrom = rtl ? -18 : 18;
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/bible'));
  const go = (book: string, chapter: number, verse: number | null = null) => {
    if (verse) focusPassage(book, chapter, verse);
    else noteChapterOpened(book, chapter);
    leave();
  };
  const searchText = () => router.replace({ pathname: '/search', params: { q: query } });
  const submit = () => {
    if (reference) go(reference.book.id, reference.chapter, reference.verse);
    else if (found.length === 1) {
      setQ('');
      setOpen(found[0].id);
    } else if (query.length >= 2) searchText();
  };
  if (opened) {
    const columns = inner >= 560 ? 8 : inner >= 400 ? 6 : 5;
    const size = (inner - GAP * (columns - 1)) / columns;
    const done = chaptersRead(opened, read);
    return (
      <ScrollView key="chapters" style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.pad, wide]}>
        <SlideIn from={slideFrom}>
          <Pressable onPress={() => setOpen(null)} accessibilityRole="button" accessibilityLabel={t('books')} style={[styles.back, { flexDirection: row }]}>
            <Icon name={rtl ? 'right' : 'left'} size={15} color={c.tint} />
            <Text style={{ color: c.tint, fontWeight: '700', fontSize: 15 }}>{t('books')}</Text>
          </Pressable>
          <View>
            <Text style={[styles.opened, { color: c.text, textAlign: align, fontFamily: rtl ? 'Amiri_700Bold' : 'CrimsonPro_600SemiBold' }]}>{opened[lang]}</Text>
            <Text style={{ color: c.muted, fontSize: 14, textAlign: align }}>{done ? t('chaptersReadOf', { n: done, m: opened.chapters }) : t('chooseChapter')}</Text>
          </View>
          <View style={[styles.grid, { flexDirection: row }]}>
            {Array.from({ length: opened.chapters }, (_, i) => i + 1).map((ch) => {
              const here = opened.id === last.book && ch === last.chapter;
              const wasRead = !!read[`${opened.id}:${ch}`];
              return (
                <Pressable key={ch} onPress={() => go(opened.id, ch)} accessibilityRole="button" accessibilityLabel={`${opened[lang]} ${ch}`} style={({ pressed }) => [styles.chapter, { width: size, height: size, backgroundColor: here ? c.tint : wasRead ? c.chip : c.card, borderColor: here ? c.tint : c.border, opacity: pressed ? 0.7 : 1 }]}>
                  <Text style={{ color: here ? (c.dark ? '#18130e' : '#fff') : c.text, fontWeight: here ? '800' : '600', fontSize: 16 }}>{ch}</Text>
                </Pressable>
              );
            })}
          </View>
        </SlideIn>
      </ScrollView>
    );
  }

  return (
    <ScrollView key="books" style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.pad, wide]} keyboardShouldPersistTaps="handled">
      <View style={[styles.findRow, { flexDirection: row }]}>
        <View style={[styles.find, { backgroundColor: c.card, borderColor: c.border, flexDirection: row }]}>
          <Icon name="search" size={18} color={c.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            onSubmitEditing={submit}
            placeholder={t('findPh')}
            placeholderTextColor={c.muted}
            returnKeyType="go"
            autoCorrect={false}
            accessibilityLabel={t('findPh')}
            style={[styles.findInput, { color: c.text, textAlign: align }]}
          />
          {q ? (
            <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('close')}>
              <Icon name="close" size={16} color={c.muted} />
            </Pressable>
          ) : null}
        </View>
        <Pressable onPress={() => router.push('/versions')} accessibilityRole="button" accessibilityLabel={t('versions')} style={[styles.version, { backgroundColor: c.chip }]}>
          <Text style={{ color: c.tint, fontWeight: '800', fontSize: 14 }}>{code === 'ar' ? 'ع' : code.split('-')[0].toUpperCase()}</Text>
        </Pressable>
      </View>

      {query ? (
        <View style={styles.gap}>
          {reference ? (
            <Pressable onPress={() => go(reference.book.id, reference.chapter, reference.verse)} accessibilityRole="button" style={({ pressed }) => [styles.goTo, { backgroundColor: c.tint, flexDirection: row, opacity: pressed ? 0.85 : 1 }]}>
              <Icon name="book" size={18} color={c.dark ? '#18130e' : '#fff'} />
              <Text style={[styles.flex, { color: c.dark ? '#18130e' : '#fff', fontWeight: '800', fontSize: 16, textAlign: align }]}>
                {t('goTo', { ref: `${reference.book[lang]} ${reference.chapter}${reference.verse ? `:${reference.verse}` : ''}` })}
              </Text>
              <Icon name={rtl ? 'left' : 'right'} size={14} color={c.dark ? '#18130e' : '#fff'} />
            </Pressable>
          ) : null}
          {found.length ? (
            <View style={[styles.grid, { flexDirection: row }]}>
              {found.map((b) => (
                <BookTile key={b.id} b={b} width={bookWidth} done={chaptersRead(b, read)} here={b.id === last.book} onOpen={setOpen} />
              ))}
            </View>
          ) : null}
          {query.length >= 2 ? (
            <Pressable onPress={searchText} accessibilityRole="button" style={({ pressed }) => [styles.searchAll, { backgroundColor: c.card, borderColor: c.border, flexDirection: row, opacity: pressed ? 0.8 : 1 }]}>
              <Icon name="search" size={17} color={c.tint} />
              <Text numberOfLines={2} style={[styles.flex, { color: c.text, fontSize: 15, fontWeight: '600', textAlign: align }]}>{t('searchTextFor', { q: query })}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <SlideIn from={slideFrom}>
          {lately.length ? (
            <View style={styles.smallGap}>
              <Text style={[styles.heading, { color: c.muted, textAlign: align }]}>{t('recentlyRead')}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.lately, { flexDirection: row, minWidth: inner }]}>
                {lately.map((x) => (
                  <Pressable key={`${x.book}.${x.chapter}`} onPress={() => go(x.book, x.chapter)} accessibilityRole="button" style={({ pressed }) => [styles.chip, { backgroundColor: c.chip, opacity: pressed ? 0.7 : 1 }]}>
                    <Text numberOfLines={1} style={{ color: c.tint, fontWeight: '700', fontSize: 14 }}>{`${bookById(x.book)?.[lang]} ${x.chapter}`}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          <Segmented value={testament} options={options} onChange={setTestament} />

          {BOOK_GROUPS.filter((g) => g.testament === testament).map((g) => (
            <View key={g.title} style={styles.smallGap}>
              {g.testament !== 'DC' ? <Text style={[styles.heading, { color: c.muted, textAlign: align }]}>{t(g.title)}</Text> : null}
              <View style={[styles.grid, { flexDirection: row }]}>
                {g.ids.map((id) => {
                  const b = bookById(id);
                  return b ? <BookTile key={id} b={b} width={bookWidth} done={chaptersRead(b, read)} here={b.id === last.book} onOpen={setOpen} /> : null;
                })}
              </View>
            </View>
          ))}
        </SlideIn>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: 16, paddingBottom: 48, gap: 14 },
  gap: { gap: 16 },
  smallGap: { gap: 9 },
  findRow: { alignItems: 'center', gap: 8 },
  find: { flex: 1, height: 48, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', gap: 9, paddingHorizontal: 14 },
  findInput: { flex: 1, height: 48, fontSize: 16, outlineStyle: 'solid', outlineWidth: 0 },
  version: { minWidth: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  goTo: { alignItems: 'center', gap: 10, padding: 16, borderRadius: 16 },
  searchAll: { alignItems: 'center', gap: 10, padding: 15, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  heading: { fontSize: 13, fontWeight: '800' },
  lately: { gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18 },
  grid: { flexWrap: 'wrap', gap: GAP },
  book: { minHeight: 92, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 10, gap: 3, justifyContent: 'space-between' },
  bookName: { fontSize: 14.5, lineHeight: 21, fontWeight: '700' },
  track: { height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 4 },
  fill: { height: 4, borderRadius: 2 },
  back: { alignItems: 'center', gap: 6, alignSelf: 'stretch', paddingVertical: 4 },
  opened: { fontSize: 32, lineHeight: 48 },
  chapter: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
