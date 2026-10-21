// The Bible reader: one chapter in Arabic or English, highlights / bookmarks / notes on the verses, listening with
// the verse being read followed on the page, and every verse's actions (explanation, share picture, ask…).
import { router } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View, type ListViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { ErrorView, Loading } from '@/components/ui';
import { VerseSheet } from '@/components/VerseSheet';
import { bookById, getBooks, loadChapter } from '@/engine';
import { useChapterAudio } from '@/lib/audio';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { markKey, noteChapterOpened, noteChapterRead, setPrefs, setState, useApp, type Mark } from '@/lib/store';
import type { Palette } from '@/lib/theme';
import type { Lang, Verse } from '@/lib/types';

export default function BibleScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  const last = useApp((s) => s.history.last);
  const focus = useApp((s) => s.focus);
  const readLang = useApp((s) => s.prefs.readLang);
  const scale = useApp((s) => s.prefs.fontScale);
  const showNums = useApp((s) => s.prefs.verseNumbers);
  const marks = useApp((s) => s.marks);
  const { book, chapter } = last;
  const bk = bookById(book);
  const list = useRef<FlatList<Verse>>(null);
  const [selected, setSelected] = useState<Verse | null>(null);
  const [flash, setFlash] = useState<number | null>(null);
  const continueListening = useRef(false);

  const { data: loaded, error, loading, reload } = useAsync(() => loadChapter(book, chapter), [book, chapter]);
  // only the chapter on screen counts (the previous one is still held while the next loads)
  const data = loaded && loaded.book.id === book && loaded.chapter === chapter ? loaded : null;

  const go = useCallback((delta: number) => {
    const books = getBooks();
    const i = books.findIndex((b) => b.id === book);
    const cur = books[i];
    if (!cur) return;
    let b = cur;
    let ch = chapter + delta;
    if (ch < 1) {
      if (i <= 0) return;
      b = books[i - 1];
      ch = b.chapters;
    } else if (ch > cur.chapters) {
      if (i >= books.length - 1) return;
      b = books[i + 1];
      ch = 1;
    }
    noteChapterOpened(b.id, ch);
  }, [book, chapter]);

  const title = bk ? `${bk[lang]} ${chapter}` : '';
  const audio = useChapterAudio(book, chapter, readLang, title, () => {
    continueListening.current = true;
    go(1);
  });

  // after a chapter's recording ends, the next chapter goes on playing
  useEffect(() => {
    if (continueListening.current && data && data.book.id === book && data.chapter === chapter) {
      continueListening.current = false;
      void audio.play();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [book, chapter]);

  // a verse to show (from search, readings, saved verses, the helper's sources)
  useEffect(() => {
    if (!focus || !data || focus.book !== book || focus.chapter !== chapter) return;
    const v = focus.verse;
    setState({ focus: null });
    if (!v) return;
    setTimeout(() => {
      try {
        list.current?.scrollToIndex({ index: Math.max(0, v - 1), animated: true, viewPosition: 0.3 });
      } catch {
        /* the list measures the row first; onScrollToIndexFailed retries */
      }
      setFlash(v);
      setTimeout(() => setFlash(null), 2200);
    }, 250);
  }, [focus, data, book, chapter]);

  // the verse being read aloud stays in view
  useEffect(() => {
    if (audio.verse > 0) {
      try {
        list.current?.scrollToIndex({ index: audio.verse - 1, animated: true, viewPosition: 0.35 });
      } catch {
        /* not measured yet */
      }
    }
  }, [audio.verse]);

  // reaching the last verse counts the chapter as read (history, reading plan)
  // (FlatList needs this callback to stay the same, so it reads the chapter from a ref)
  const chapterRef = useRef<{ book: string; chapter: number; count: number } | null>(null);
  useEffect(() => {
    chapterRef.current = data ? { book: data.book.id, chapter: data.chapter, count: data.verses.length } : null;
  }, [data]);
  const onViewable = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const seen = viewableItems.map((x) => (x.item as Verse).n);
    const last = seen.length ? Math.max(...seen) : 0;
    const ch = chapterRef.current;
    if (ch && last === ch.count) noteChapterRead(ch.book, ch.chapter);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: Verse }) => (
      <VerseRow
        verse={item}
        lang={readLang}
        scale={scale}
        showNum={showNums}
        mark={marks[markKey(book, chapter, item.n)]}
        speaking={audio.verse === item.n}
        flash={flash === item.n}
        palette={c}
        onPress={setSelected}
      />
    ),
    [readLang, scale, showNums, marks, book, chapter, audio.verse, flash, c],
  );

  const header = useMemo(
    () => (
      <View style={styles.head}>
        <Text style={[styles.headTitle, { color: c.tint, fontFamily: lang === 'ar' ? 'Amiri_700Bold' : 'CrimsonPro_600SemiBold' }]}>{title}</Text>
        <Text style={[styles.ornament, { color: c.gold }]}>✦ ✦ ✦</Text>
      </View>
    ),
    [c, lang, title],
  );

  const footer = useMemo(
    () => (
      <View style={styles.foot}>
        <Pressable onPress={() => router.push({ pathname: '/explain/[book]/[chapter]', params: { book, chapter: String(chapter) } })} style={[styles.footBtn, { borderColor: c.tint }]}>
          <Icon name="sparkles" color={c.tint} size={18} />
          <Text style={{ color: c.tint, fontWeight: '700' }}>{t('wholeChapter')}</Text>
        </Pressable>
        <View style={styles.footNav}>
          <Pressable onPress={() => go(lang === 'ar' ? 1 : -1)} style={[styles.navBtn, { backgroundColor: c.chip }]} accessibilityLabel={lang === 'ar' ? t('next') : t('prev')}>
            <Icon name="left" color={c.tint} size={18} />
            <Text style={{ color: c.tint, fontWeight: '600' }}>{lang === 'ar' ? t('next') : t('prev')}</Text>
          </Pressable>
          <Pressable onPress={() => go(lang === 'ar' ? -1 : 1)} style={[styles.navBtn, { backgroundColor: c.chip }]} accessibilityLabel={lang === 'ar' ? t('prev') : t('next')}>
            <Text style={{ color: c.tint, fontWeight: '600' }}>{lang === 'ar' ? t('prev') : t('next')}</Text>
            <Icon name="right" color={c.tint} size={18} />
          </Pressable>
        </View>
        {audio.credit ? <Text style={[styles.credit, { color: c.muted }]}>♪ {audio.credit.name}</Text> : null}
      </View>
    ),
    [c, t, lang, go, book, chapter, audio.credit],
  );

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <View style={[styles.bar, { paddingTop: insets.top + 6, backgroundColor: c.bg, borderBottomColor: c.border }]}>
        <Pressable onPress={() => router.push('/search')} style={styles.barBtn} accessibilityLabel={t('search')}>
          <Icon name="search" color={c.tint} />
        </Pressable>
        <Pressable onPress={() => router.push('/books')} style={[styles.pill, { backgroundColor: c.chip }]} accessibilityLabel={t('books')}>
          <Text numberOfLines={1} style={[styles.pillText, { color: c.text }]}>{title}</Text>
          <Icon name="down" color={c.muted} size={14} />
        </Pressable>
        <View style={styles.barRight}>
          <Pressable onPress={() => setPrefs({ readLang: readLang === 'ar' ? 'en' : 'ar' })} style={[styles.langBtn, { borderColor: c.border }]} accessibilityLabel={t('readLanguage')}>
            <Text style={{ color: c.tint, fontWeight: '800', fontSize: 13 }}>{readLang === 'ar' ? 'EN' : 'ع'}</Text>
          </Pressable>
          <Pressable onPress={() => (audio.active ? audio.stop() : void audio.play())} style={styles.barBtn} accessibilityLabel={audio.active ? t('stop') : t('listen')}>
            {audio.loading ? <ActivityIndicator color={c.tint} /> : <Icon name={audio.active ? 'stop' : 'play'} color={audio.unavailable ? c.muted : c.tint} />}
          </Pressable>
        </View>
      </View>

      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <ErrorView error={error} onRetry={reload} />
      ) : data ? (
        <FlatList
          ref={list}
          data={data.verses}
          keyExtractor={(v) => String(v.n)}
          renderItem={renderItem}
          ListHeaderComponent={header}
          ListFooterComponent={footer}
          contentContainerStyle={styles.listPad}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          onScrollToIndexFailed={(e) => setTimeout(() => list.current?.scrollToIndex({ index: e.index, animated: true, viewPosition: 0.3 }), 300)}
          initialNumToRender={30}
          windowSize={11}
        />
      ) : null}

      <VerseSheet book={book} chapter={chapter} verse={selected} onClose={() => setSelected(null)} />
    </View>
  );
}

const VerseRow = memo(function VerseRow({ verse, lang, scale, showNum, mark, speaking, flash, palette: c, onPress }: { verse: Verse; lang: Lang; scale: number; showNum: boolean; mark?: Mark; speaking: boolean; flash: boolean; palette: Palette; onPress: (v: Verse) => void }) {
  const ar = lang === 'ar';
  const text = ar ? verse.ar : verse.en;
  const fs = (ar ? 21 : 19) * scale;
  const bg = speaking || flash ? c.chip : mark?.hl ? c.highlight[mark.hl] : 'transparent';
  return (
    <Pressable onPress={() => onPress(verse)} style={({ pressed }) => [styles.verse, { backgroundColor: bg, opacity: pressed ? 0.7 : 1, borderColor: speaking ? c.tint : 'transparent' }]}>
      <Text style={{ color: c.text, fontSize: fs, lineHeight: fs * (ar ? 1.9 : 1.6), textAlign: ar ? 'right' : 'left', writingDirection: ar ? 'rtl' : 'ltr', fontFamily: ar ? 'Amiri_400Regular' : 'CrimsonPro_400Regular' }}>
        {showNum ? <Text style={{ color: c.verseNum, fontSize: fs * 0.62, fontWeight: '700' }}>{verse.n} </Text> : null}
        {text || '—'}
        {mark?.bm ? <Text style={{ color: c.tint, fontSize: fs * 0.7 }}>  ★</Text> : null}
        {mark?.note ? <Text style={{ color: c.gold, fontSize: fs * 0.7 }}>  ✎</Text> : null}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, gap: 6 },
  barBtn: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  barRight: { flexDirection: 'row', alignItems: 'center' },
  pill: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999 },
  pillText: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  langBtn: { minWidth: 34, height: 30, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  listPad: { paddingHorizontal: 14, paddingBottom: 40 },
  head: { alignItems: 'center', paddingTop: 22, paddingBottom: 14 },
  headTitle: { fontSize: 30 },
  ornament: { letterSpacing: 6, marginTop: 4 },
  verse: { paddingVertical: 6, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1.5, marginVertical: 1 },
  foot: { paddingTop: 26, gap: 14 },
  footBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderRadius: 12, paddingVertical: 12 },
  footNav: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  navBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 12 },
  credit: { textAlign: 'center', fontSize: 12 },
});
