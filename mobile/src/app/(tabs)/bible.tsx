// The Bible reader: one chapter in Arabic, English or one of the other translations (one language at a time),
// highlights / bookmarks / notes, listening with the verse being read followed on the page, the reader's own
// settings (Aa), read mode (the bars hide and the text fills the screen, with auto-scroll) and every verse's actions.
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, useFocusEffect, useNavigation } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { ReaderSettings } from '@/components/ReaderSettings';
import { Button, ErrorView, Loading, wide } from '@/components/ui';
import { VerseSheet } from '@/components/VerseSheet';
import { bookById, getBooks, loadChapter } from '@/engine';
import { askHelper } from '@/lib/askHelper';
import { useChapterAudio } from '@/lib/audio';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { tabBarStyle, useTabBarSpace } from '@/lib/tabBar';
import { t as translate } from '@/lib/i18n';
import { usePage } from '@/lib/page';
import { markKey, noteChapterOpened, noteChapterRead, setPrefs, setState, useApp, type Mark } from '@/lib/store';
import type { Palette } from '@/lib/theme';
import { fontFor, isOwn, listVersions, loadVersionBook, versionVerses, verseText, type ReaderVerse } from '@/lib/translations';

const SPEEDS = [0.5, 0.9, 1.4, 2.1, 3]; // auto-scroll, points per frame (about 60 frames a second)

export default function BibleScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  // room at the foot for the floating tab bar
  const tabSpace = useTabBarSpace();
  const navigation = useNavigation();
  const last = useApp((s) => s.history.last);
  const focus = useApp((s) => s.focus);
  const readLang = useApp((s) => s.prefs.readLang);
  const code = useApp((s) => s.prefs.version) || readLang;
  const scale = useApp((s) => s.prefs.fontScale);
  const spacing = useApp((s) => s.prefs.lineSpacing);
  const keepAwake = useApp((s) => s.prefs.keepAwake);
  const showNums = useApp((s) => s.prefs.verseNumbers);
  const marks = useApp((s) => s.marks);
  const { book, chapter } = last;
  const bk = bookById(book);
  const list = useRef<FlatList<ReaderVerse>>(null);
  const [selected, setSelected] = useState<ReaderVerse | null>(null);
  const [flash, setFlash] = useState<number | null>(null);
  const [settings, setSettings] = useState(false);
  const [readMode, setReadMode] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  const [speed, setSpeed] = useState(1);
  const offset = useRef(0);
  const continueListening = useRef(false);

  const { data: loaded, error, loading, reload } = useAsync(() => loadChapter(book, chapter), [book, chapter]);
  // only the chapter on screen counts (the previous one is still held while the next loads)
  const data = loaded && loaded.book.id === book && loaded.chapter === chapter ? loaded : null;
  const versions = useAsync(() => listVersions(), []);
  const vBook = useAsync(() => (isOwn(code) ? Promise.resolve(null) : loadVersionBook(code, book)), [code, book]);
  const own = isOwn(code);
  const version = versions.data?.find((v) => v.code === code);
  const rtl = code === 'ar' || version?.dir === 'rtl';
  const font = fontFor(code);
  const vb = vBook.data && vBook.data.book === book && vBook.data.code === code ? vBook.data : null;
  const verses: ReaderVerse[] = useMemo(() => (!data ? [] : own ? data.verses : versionVerses(data.verses, vb?.chapters[chapter - 1])), [data, own, vb, chapter]);
  const missing = !own && !vBook.loading && !!data && verses.length === 0;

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

  // a clear sideways swipe turns the chapter (towards the next one: left in English, right in Arabic); only a move
  // much more sideways than up or down counts, so scrolling is untouched
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const onTouchStart = (e: GestureResponderEvent) => {
    touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, t: Date.now() };
  };
  const onTouchEnd = (e: GestureResponderEvent) => {
    const s0 = touch.current;
    touch.current = null;
    if (!s0 || readMode) return;
    const dx = e.nativeEvent.pageX - s0.x;
    const dy = e.nativeEvent.pageY - s0.y;
    if (Math.abs(dx) < 80 || Math.abs(dx) < Math.abs(dy) * 2.5 || Date.now() - s0.t > 700) return;
    go((lang === 'ar' ? dx > 0 : dx < 0) ? 1 : -1);
  };

  const bookName = own ? bk?.[lang] : vb?.name || bk?.[lang];
  const title = bookName ? `${bookName} ${chapter}` : '';
  // what the Ask button knows: this chapter, in the words being read
  const pageInfo = useMemo(
    () => (title && verses.length ? { title, book, chapter, text: verses.map((v) => `${v.n} ${v.x || (readLang === 'ar' ? v.ar : v.en)}`).join('\n') } : null),
    [title, book, chapter, verses, readLang],
  );
  usePage(pageInfo);
  const audio = useChapterAudio(book, chapter, code, title, () => {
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
    offset.current = 0;
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [book, chapter]);

  // the screen stays on while the reader is open (a setting)
  useFocusEffect(
    useCallback(() => {
      if (!keepAwake) return undefined;
      void activateKeepAwakeAsync('reader').catch(() => undefined);
      return () => void deactivateKeepAwake('reader').catch(() => undefined);
    }, [keepAwake]),
  );

  // read mode: the tab bar (and the mini player above it) hide too
  useEffect(() => {
    navigation.setOptions({ tabBarStyle: readMode ? { display: 'none' } : tabBarStyle(c) });
  }, [navigation, readMode, c]);

  // auto-scroll, in read mode
  useEffect(() => {
    if (!scrolling) return undefined;
    const id = setInterval(() => {
      offset.current += SPEEDS[speed] * 2;
      list.current?.scrollToOffset({ offset: offset.current, animated: false });
    }, 33);
    return () => clearInterval(id);
  }, [scrolling, speed]);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    offset.current = contentOffset.y;
    if (contentOffset.y + layoutMeasurement.height >= contentSize.height - 2) setScrolling(false);
  }, []);
  const leaveReadMode = () => {
    setScrolling(false);
    setReadMode(false);
  };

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

  // reaching the last verse counts the chapter as read (history, reading plan, streak)
  // (FlatList needs this callback to stay the same, so it reads the chapter from a ref)
  const chapterRef = useRef<{ book: string; chapter: number; count: number } | null>(null);
  useEffect(() => {
    chapterRef.current = data && verses.length ? { book: data.book.id, chapter: data.chapter, count: verses.length } : null;
  }, [data, verses.length]);
  const onViewable = useCallback(({ viewableItems }: { viewableItems: ViewToken<ReaderVerse>[] }) => {
    const seen = viewableItems.map((x) => x.item.n);
    const top = seen.length ? Math.max(...seen) : 0;
    const ch = chapterRef.current;
    if (ch && top === ch.count) noteChapterRead(ch.book, ch.chapter);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: ReaderVerse }) => (
      <VerseRow
        verse={item}
        text={verseText(item, code)}
        rtl={rtl}
        font={font}
        base={code === 'ar' ? 21 : 19}
        scale={scale}
        spacing={spacing}
        showNum={showNums}
        mark={marks[markKey(book, chapter, item.n)]}
        speaking={audio.verse === item.n}
        word={audio.verse === item.n ? audio.word : -1}
        flash={flash === item.n}
        palette={c}
        onPress={setSelected}
      />
    ),
    [code, rtl, font, scale, spacing, showNums, marks, book, chapter, audio.verse, audio.word, flash, c],
  );

  const header = useMemo(
    () => (
      <View style={[styles.head, readMode && { paddingTop: insets.top + 18 }]}>
        <Text style={[styles.headTitle, { color: c.tint, fontFamily: code === 'ar' ? 'Amiri_700Bold' : font ? 'CrimsonPro_600SemiBold' : undefined, writingDirection: rtl ? 'rtl' : 'ltr' }]}>{title}</Text>
        <Text style={[styles.ornament, { color: c.gold }]}>✦ ✦ ✦</Text>
        {!own && version ? <Text style={[styles.edition, { color: c.muted }]}>{version.ed ? version.ed[lang] : version.title}</Text> : null}
      </View>
    ),
    [c, code, font, rtl, title, own, version, lang, readMode, insets.top],
  );

  const footer = useMemo(
    () => (
      <View style={[styles.foot, readMode && { paddingBottom: 90 }]}>
        <Pressable onPress={() => router.push({ pathname: '/explain/[book]/[chapter]', params: { book, chapter: String(chapter) } })} style={[styles.footBtn, { borderColor: c.tint }]}>
          <Icon name="sparkles" color={c.tint} size={18} />
          <Text style={{ color: c.tint, fontWeight: '700' }}>{t('wholeChapter')}</Text>
        </Pressable>
        {/* the helper's AI on this chapter: its summary (asked in the language it is read in), and a quiz */}
        <View style={[styles.footNav, lang === 'ar' && { flexDirection: 'row-reverse' }]}>
          <Pressable onPress={() => askHelper(translate(readLang, 'summaryQ', { b: bookById(book)?.[readLang] || book, c: chapter }), { book, chapter })} style={[styles.toolBtn, { backgroundColor: c.chip }]} accessibilityRole="button">
            <Icon name="idea" color={c.tint} size={17} />
            <Text style={{ color: c.tint, fontWeight: '700' }}>{t('summarizeChapter')}</Text>
          </Pressable>
          <Pressable onPress={() => router.push({ pathname: '/quiz', params: { book, chapter: String(chapter) } })} style={[styles.toolBtn, { backgroundColor: c.chip }]} accessibilityRole="button">
            <Icon name="quiz" color={c.tint} size={17} />
            <Text style={{ color: c.tint, fontWeight: '700' }}>{t('quizChapter')}</Text>
          </Pressable>
        </View>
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
        {!own && version ? <Text style={[styles.credit, { color: c.muted }]}>{version.licence}</Text> : null}
      </View>
    ),
    [c, t, lang, go, book, chapter, audio.credit, own, version, readMode, readLang],
  );

  const versionLabel = code === 'ar' ? 'ع' : code.split('-')[0].toUpperCase();

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {readMode ? null : (
        <View style={[styles.bar, { paddingTop: insets.top + 6, backgroundColor: c.bg, borderBottomColor: c.border }]}>
          <Pressable onPress={() => router.push('/search')} style={styles.barBtn} accessibilityRole="button" accessibilityLabel={t('search')}>
            <Icon name="search" color={c.tint} />
          </Pressable>
          <Pressable onPress={() => router.push('/books')} style={[styles.pill, { backgroundColor: c.chip }]} accessibilityRole="button" accessibilityLabel={t('books')}>
            <Text numberOfLines={1} style={[styles.pillText, { color: c.text }]}>{title}</Text>
            <Icon name="down" color={c.muted} size={14} />
          </Pressable>
          <View style={styles.barRight}>
            <Pressable onPress={() => router.push('/versions')} style={[styles.langBtn, { borderColor: c.border }]} accessibilityRole="button" accessibilityLabel={t('versions')}>
              <Text style={{ color: c.tint, fontWeight: '800', fontSize: 13 }}>{versionLabel}</Text>
            </Pressable>
            <Pressable onPress={() => setSettings(true)} style={styles.barBtn} accessibilityRole="button" accessibilityLabel={t('readerSettings')}>
              <Icon name="textSize" color={c.tint} />
            </Pressable>
            <Pressable onPress={() => (audio.active ? audio.stop() : void audio.play())} style={styles.barBtn} accessibilityRole="button" accessibilityLabel={audio.active ? t('stop') : t('listen')}>
              {audio.loading ? <ActivityIndicator color={c.tint} /> : <Icon name={audio.active ? 'stop' : 'play'} color={audio.unavailable ? c.muted : c.tint} />}
            </Pressable>
          </View>
        </View>
      )}

      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <ErrorView error={error} onRetry={reload} />
      ) : missing ? (
        <View style={styles.missing}>
          <Text style={[styles.missingText, { color: c.muted }]}>{t('notInVersion')}</Text>
          <Button title={t('readInOwn')} icon="book" onPress={() => setPrefs({ version: '' })} />
        </View>
      ) : data && (own || vb) ? (
        <FlatList
          ref={list}
          data={verses}
          keyExtractor={(v) => String(v.n)}
          renderItem={renderItem}
          ListHeaderComponent={header}
          ListFooterComponent={footer}
          contentContainerStyle={[styles.listPad, wide, !readMode && { paddingBottom: tabSpace }]}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          onScroll={onScroll}
          onScrollBeginDrag={() => setScrolling(false)}
          scrollEventThrottle={64}
          onScrollToIndexFailed={(e) => setTimeout(() => list.current?.scrollToIndex({ index: e.index, animated: true, viewPosition: 0.3 }), 300)}
          initialNumToRender={30}
          windowSize={11}
        />
      ) : (
        <Loading />
      )}

      {readMode ? (
        <View style={[styles.readBar, { bottom: insets.bottom + 14, backgroundColor: c.card, borderColor: c.border }]}>
          <Pressable onPress={leaveReadMode} style={styles.rbBtn} accessibilityRole="button" accessibilityLabel={t('exitReadMode')}>
            <Icon name="close" size={20} color={c.text} />
          </Pressable>
          <Pressable onPress={() => setSpeed((s) => Math.max(0, s - 1))} style={styles.rbBtn} accessibilityRole="button" accessibilityLabel={t('slower')}>
            <Text style={[styles.rbText, { color: c.text }]}>−</Text>
          </Pressable>
          <Pressable onPress={() => setScrolling((v) => !v)} style={[styles.rbMain, { backgroundColor: c.tint }]} accessibilityRole="button" accessibilityLabel={t('autoScroll')}>
            <Icon name={scrolling ? 'pause' : 'scroll'} size={20} color={c.dark ? '#18130e' : '#fff'} />
          </Pressable>
          <Pressable onPress={() => setSpeed((s) => Math.min(SPEEDS.length - 1, s + 1))} style={styles.rbBtn} accessibilityRole="button" accessibilityLabel={t('faster')}>
            <Text style={[styles.rbText, { color: c.text }]}>+</Text>
          </Pressable>
          <Text style={[styles.rbSpeed, { color: c.muted }]}>{`${speed + 1}/${SPEEDS.length}`}</Text>
        </View>
      ) : null}

      <ReaderSettings open={settings} onClose={() => setSettings(false)} onReadMode={() => setReadMode(true)} />
      <VerseSheet book={book} chapter={chapter} verse={selected} onClose={() => setSelected(null)} />
    </View>
  );
}

// the verse's words (split at spaces, as the recording's word timings count them) with the one being read marked
function wordsWithNow(text: string, now: number, style: object) {
  let n = -1;
  return text.split(/(\s+)/).map((part, i) => {
    if (!part || /^\s+$/.test(part)) return part;
    n++;
    return n === now ? <Text key={i} style={style}>{part}</Text> : part;
  });
}

const VerseRow = memo(function VerseRow({ verse, text, rtl, font, base, scale, spacing, showNum, mark, speaking, word, flash, palette: c, onPress }: {
  verse: ReaderVerse; text: string; rtl: boolean; font: string | undefined; base: number; scale: number; spacing: number; showNum: boolean;
  mark?: Mark; speaking: boolean; word: number; flash: boolean; palette: Palette; onPress: (v: ReaderVerse) => void;
}) {
  const fs = base * scale;
  const bg = speaking || flash ? c.chip : mark?.hl ? c.highlight[mark.hl] : 'transparent';
  const now = { backgroundColor: c.dark ? 'rgba(214, 180, 90, 0.38)' : 'rgba(233, 196, 106, 0.55)', borderRadius: 4 };
  return (
    <Pressable onPress={() => onPress(verse)} accessibilityHint={String(verse.n)} style={({ pressed }) => [styles.verse, { backgroundColor: bg, opacity: pressed ? 0.7 : 1, borderColor: speaking ? c.tint : 'transparent' }]}>
      <Text style={{ color: c.text, fontSize: fs, lineHeight: fs * (rtl ? 1.9 : 1.6) * spacing, textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr', fontFamily: font }}>
        {showNum ? <Text style={{ color: c.verseNum, fontSize: fs * 0.62, fontWeight: '700' }}>{verse.n} </Text> : null}
        {speaking && word >= 0 && text ? wordsWithNow(text, word, now) : text || '—'}
        {mark?.bm ? <Text style={{ color: c.tint, fontSize: fs * 0.7 }}>  ★</Text> : null}
        {mark?.note ? <Text style={{ color: c.gold, fontSize: fs * 0.7 }}>  ✎</Text> : null}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, gap: 4 },
  barBtn: { width: 40, height: 42, alignItems: 'center', justifyContent: 'center' },
  barRight: { flexDirection: 'row', alignItems: 'center' },
  pill: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 999 },
  pillText: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  langBtn: { minWidth: 34, height: 30, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, marginHorizontal: 2 },
  listPad: { paddingHorizontal: 14, paddingBottom: 40 },
  head: { alignItems: 'center', paddingTop: 22, paddingBottom: 14 },
  headTitle: { fontSize: 30 },
  ornament: { letterSpacing: 6, marginTop: 4 },
  edition: { fontSize: 12, marginTop: 6 },
  verse: { paddingVertical: 6, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1.5, marginVertical: 1 },
  foot: { paddingTop: 26, gap: 14 },
  footBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderRadius: 12, paddingVertical: 12 },
  footNav: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  toolBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, paddingVertical: 11 },
  navBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 12 },
  credit: { textAlign: 'center', fontSize: 12 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  missingText: { fontSize: 16, textAlign: 'center' },
  readBar: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  rbBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  rbMain: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  rbText: { fontSize: 22, fontWeight: '700' },
  rbSpeed: { fontSize: 12, minWidth: 28, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
