// The Bible reader: every chapter of the Bible is one page, side by side, and a swipe turns to the next (right in Arabic,
// left in English), with the chapter following the finger. On each page: highlights / bookmarks / notes, the verse being
// read aloud followed on the page, and every verse's actions. Over the pages a floating bar with the chapter and how far
// through it the reader is; scrolling down puts the bars away so only the words are left, scrolling up brings them back.
// Also the reader's own settings (Aa) and read mode (auto-scroll, no bars at all).
import { Text } from '@/components/ScaledText';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useNavigation } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { ActivityIndicator, Animated, FlatList, Platform, Pressable, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type ViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChapterSwiper } from '@/components/ChapterSwiper';
import { GlassPanel } from '@/components/Glass';
import { Icon, type IconName } from '@/components/Icon';
import { ReadingSurface, useLook } from '@/components/Reading';
import { ReaderSettings } from '@/components/ReaderSettings';
import { Button, ErrorView, Loading, wide } from '@/components/ui';
import { VerseSheet } from '@/components/VerseSheet';
import { bookById, getBooks, loadChapter } from '@/engine';
import { askHelper } from '@/lib/askHelper';
import { useChapterAudio } from '@/lib/audio';
import { setBarsAway } from '@/lib/bars';
import { allChapters, type ChapterPlace } from '@/lib/chapters';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { t as translate } from '@/lib/i18n';
import { usePage } from '@/lib/page';
import { getPlace, loadPlace, rememberVerse } from '@/lib/place';
import { getState, markKey, noteChapterOpened, noteChapterRead, setPrefs, setState, useApp, type Mark } from '@/lib/store';
import { seeThrough, tabBarStyle, useTabBarSpace } from '@/lib/tabBar';
import { MARGINS, versionFont, type FontId, type MarginId } from '@/lib/look';
import { onTint, type Palette } from '@/lib/theme';
import { fontFor, isOwn, listVersions, loadVersionBook, versionVerses, verseText, type ReaderVerse, type Version } from '@/lib/translations';

const SPEEDS = [0.5, 0.9, 1.4, 2.1, 3]; // auto-scroll, points per frame (about 60 frames a second)
const NATIVE_MOTION = Platform.OS !== 'web';
const BAR = 44; // the floating bar's height
const VIEWABLE = { itemVisiblePercentThreshold: 60 };
const RTL_LETTERS = /[\u0590-\u08ff]/;

/** One chapter's verses in the version being read. */
function useChapterText(book: string, chapter: number, code: string) {
  const { data: loaded, error, loading, reload } = useAsync(() => loadChapter(book, chapter), [book, chapter]);
  // only this chapter counts (the previous one is still held while the next loads)
  const data = loaded && loaded.book.id === book && loaded.chapter === chapter ? loaded : null;
  const vBook = useAsync(() => (isOwn(code) ? Promise.resolve(null) : loadVersionBook(code, book)), [code, book]);
  const own = isOwn(code);
  const vb = vBook.data && vBook.data.book === book && vBook.data.code === code ? vBook.data : null;
  // a verse with no words in this version (the sources of the Deuterocanon differ in length) is not shown
  const verses: ReaderVerse[] = useMemo(() => (!data ? [] : (own ? data.verses : versionVerses(data.verses, vb?.chapters[chapter - 1])).filter((v) => verseText(v, code).trim())), [data, own, vb, chapter, code]);
  const missing = !own && !vBook.loading && !vBook.error && !!data && verses.length === 0;
  return { data, error, loading, reload, own, vb, verses, missing, vError: vBook.error, vReload: vBook.reload };
}

export default function BibleScreen() {
  // the reading look: the theme's colours (on parchment in the classic theme) or the reader's own, its font and margins
  const look = useLook();
  const c = look.c;
  const readFont: FontId = look.font === 'bold' && !look.fontsReady ? 'book' : look.font;
  const t = useT();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const book = useApp((s) => s.history.last.book);
  const chapter = useApp((s) => s.history.last.chapter);
  const readLang = useApp((s) => s.prefs.readLang);
  const code = useApp((s) => s.prefs.version) || readLang;
  const keepAwake = useApp((s) => s.prefs.keepAwake);
  const [selected, setSelected] = useState<ReaderVerse | null>(null);
  const [settings, setSettings] = useState(false);
  const [readMode, setReadMode] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  const [speed, setSpeed] = useState(1);

  const text = useChapterText(book, chapter, code);
  const versions = useAsync(() => listVersions(), []);
  const version = versions.data?.find((v) => v.code === code);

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

  const bookName = text.own ? bookById(book)?.[lang] : text.vb?.name || bookById(book)?.[lang];
  const title = bookName ? `${bookName} ${chapter}` : '';
  // what the Ask button knows: this chapter, in the words being read
  const pageInfo = useMemo(
    () => (title && text.verses.length ? { title, book, chapter, text: text.verses.map((v) => `${v.n} ${v.x || (readLang === 'ar' ? v.ar : v.en)}`).join('\n') } : null),
    [title, book, chapter, text.verses, readLang],
  );
  usePage(pageInfo);
  // listening goes on from chapter to chapter in the one player; the reader turns the page with it
  const audio = useChapterAudio(book, chapter, code, noteChapterOpened);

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

  // the floating bars: away while scrolling down, back when scrolling up, at the top and at the end of a chapter
  const [bars] = useState(() => new Animated.Value(1));
  const barsIn = useRef(true);
  const [barsShown, setBarsShown] = useState(true);
  const [progress] = useState(() => new Animated.Value(0));
  const lastY = useRef(0);
  const travel = useRef(0);
  const listening = useRef(false);
  const readingOnly = useRef(false);
  useEffect(() => {
    listening.current = audio.active;
  }, [audio.active]);
  const showBars = useCallback((on: boolean) => {
    if (barsIn.current === on) return;
    barsIn.current = on;
    setBarsShown(on);
    setBarsAway(!on);
    Animated.timing(bars, { toValue: on ? 1 : 0, duration: 220, useNativeDriver: NATIVE_MOTION }).start();
  }, [bars]);
  // (jump: moved to a verse or another chapter, not by a finger)
  const onScrolled = useCallback((y: number, whole: number, view: number, jump: boolean) => {
    const dy = y - lastY.current;
    lastY.current = y;
    const end = Math.max(1, whole - view);
    progress.setValue(Math.min(1, Math.max(0, y / end)));
    if (readingOnly.current) return;
    if (jump || y < 60 || y > end - 4 || listening.current) {
      travel.current = 0;
      showBars(true);
      return;
    }
    travel.current = Math.sign(dy) === Math.sign(travel.current) ? travel.current + dy : dy;
    if (travel.current > 36) showBars(false);
    else if (travel.current < -24) showBars(true);
  }, [progress, showBars]);
  // (the tab bar and the Ask button belong to every page: they come back on leaving this one)
  useFocusEffect(
    useCallback(() => {
      if (!barsIn.current) setBarsAway(true);
      return () => setBarsAway(false);
    }, []),
  );

  const enterReadMode = () => {
    readingOnly.current = true;
    setReadMode(true);
    barsIn.current = false;
    setBarsAway(true);
  };
  const leaveReadMode = () => {
    readingOnly.current = false;
    setScrolling(false);
    setReadMode(false);
    barsIn.current = true;
    setBarsShown(true);
    setBarsAway(false);
    bars.setValue(1);
  };

  const stopAutoScroll = useCallback(() => setScrolling(false), []);

  const renderPage = useCallback(
    (place: ChapterPlace, active: boolean) => (
      <ChapterPage
        book={place.book}
        chapter={place.chapter}
        active={active}
        code={code}
        version={version}
        palette={c}
        readFont={readFont}
        margin={look.margin}
        readMode={readMode}
        audioVerse={active ? audio.verse : 0}
        audioWord={active ? audio.word : -1}
        credit={active ? audio.credit || undefined : undefined}
        autoScroll={active && scrolling}
        speed={speed}
        go={go}
        onSelect={setSelected}
        onScrolled={onScrolled}
        onStopAutoScroll={stopAutoScroll}
      />
    ),
    [code, version, c, readFont, look.margin, readMode, audio.verse, audio.word, audio.credit, scrolling, speed, go, onScrolled, stopAutoScroll],
  );

  const shade = look.edge;
  const barMove = { opacity: bars, transform: [{ translateY: bars.interpolate({ inputRange: [0, 1], outputRange: [-(insets.top + BAR + 16), 0] }) }] };

  return (
    // (the page around the app, on the web, takes the edge colour of the parchment or of the reader's own page)
    <ReadingSurface look={look} screen>
      {Platform.OS === 'web'
        ? <ChapterSwiper book={book} chapter={chapter} rightToLeft={lang === 'ar'} renderPage={renderPage} />
        : <ChapterPager book={book} chapter={chapter} rightToLeft={lang === 'ar'} renderPage={renderPage} />}

      {/* the words pass under the clock softly */}
      <LinearGradient pointerEvents="none" colors={[shade, seeThrough(shade, 0)]} style={[styles.topShade, { height: insets.top + 14 }]} />

      {readMode ? null : (
        <Animated.View pointerEvents={barsShown ? 'box-none' : 'none'} style={[styles.top, { top: insets.top + 6 }, barMove]}>
          <RoundButton icon="textSize" label={t('readerSettings')} onPress={() => setSettings(true)} />
          <GlassPanel radius={BAR / 2} style={styles.flex}>
            <View style={styles.barRow}>
              <Pressable onPress={() => go(lang === 'ar' ? 1 : -1)} hitSlop={4} style={styles.arrow} accessibilityRole="button" accessibilityLabel={lang === 'ar' ? t('next') : t('prev')}>
                <Icon name="left" color={c.tint} size={17} />
              </Pressable>
              <Pressable onPress={() => router.push('/books')} style={styles.barTitle} accessibilityRole="button" accessibilityLabel={t('books')}>
                <Text numberOfLines={1} style={[styles.barText, { color: c.text }]}>{title}</Text>
                <Icon name="down" color={c.muted} size={13} />
              </Pressable>
              <Pressable onPress={() => go(lang === 'ar' ? -1 : 1)} hitSlop={4} style={styles.arrow} accessibilityRole="button" accessibilityLabel={lang === 'ar' ? t('prev') : t('next')}>
                <Icon name="right" color={c.tint} size={17} />
              </Pressable>
            </View>
            <View style={[styles.progressTrack, { alignItems: lang === 'ar' ? 'flex-end' : 'flex-start' }]}>
              <Animated.View style={[styles.progress, { backgroundColor: c.tint, width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
            </View>
          </GlassPanel>
          <RoundButton icon={audio.on ? 'pause' : 'play'} label={audio.on ? t('pause') : t('listen')} color={audio.unavailable ? c.muted : undefined} busy={audio.loading} onPress={() => void audio.toggle()} />
        </Animated.View>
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
            <Icon name={scrolling ? 'pause' : 'scroll'} size={20} color={onTint(c)} />
          </Pressable>
          <Pressable onPress={() => setSpeed((s) => Math.min(SPEEDS.length - 1, s + 1))} style={styles.rbBtn} accessibilityRole="button" accessibilityLabel={t('faster')}>
            <Text style={[styles.rbText, { color: c.text }]}>+</Text>
          </Pressable>
          <Text style={[styles.rbSpeed, { color: c.muted }]}>{`${speed + 1}/${SPEEDS.length}`}</Text>
        </View>
      ) : null}

      <ReaderSettings open={settings} onClose={() => setSettings(false)} onReadMode={enterReadMode} />
      <VerseSheet book={book} chapter={chapter} verse={selected} onClose={() => setSelected(null)} onListen={(n) => void audio.fromVerse(n)} />
    </ReadingSurface>
  );
}

function RoundButton({ icon, label, onPress, color, busy }: { icon: IconName; label: string; onPress: () => void; color?: string; busy?: boolean }) {
  const c = useTheme();
  return (
    <GlassPanel radius={BAR / 2}>
      <Pressable onPress={onPress} style={styles.round} accessibilityRole="button" accessibilityLabel={label}>
        {busy ? <ActivityIndicator color={c.tint} /> : <Icon name={icon} color={color || c.tint} size={21} />}
      </Pressable>
    </GlassPanel>
  );
}

/**
 * Every chapter of the Bible side by side, so turning a chapter is a real swipe (in Arabic the next chapter lies to the
 * left, so the list runs backwards). Only the chapter in view and its two neighbours exist at a time. What the reader
 * swipes to becomes the chapter open in the app; a chapter opened from elsewhere is scrolled to here. For the phone apps
 * only: in a browser this list ran away on an iPhone (components/ChapterSwiper.tsx says how).
 */
function ChapterPager({ book, chapter, rightToLeft, renderPage }: { book: string; chapter: number; rightToLeft: boolean; renderPage: (place: ChapterPlace, active: boolean) => ReactElement }) {
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  const pager = useRef<FlatList<ChapterPlace>>(null);
  const chapters = useMemo(() => {
    const all = allChapters(getBooks());
    return rightToLeft ? all.reverse() : all;
  }, [rightToLeft]);
  const index = useMemo(() => Math.max(0, chapters.findIndex((x) => x.book === book && x.chapter === chapter)), [chapters, book, chapter]);
  // the page the pager is on or on its way to
  const shown = useRef(index);
  // until when the pager is being moved by this code, not by the reader
  const movingUntil = useRef(0);
  const touched = useRef(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const moveTo = useCallback((i: number, animated: boolean) => {
    shown.current = i;
    movingUntil.current = Date.now() + (animated ? 700 : 300);
    touched.current = false;
    pager.current?.scrollToOffset({ offset: i * width, animated });
  }, [width]);

  // a chapter opened from elsewhere, or by the arrows and buttons
  useEffect(() => {
    if (shown.current !== index) moveTo(index, Math.abs(shown.current - index) === 1);
  }, [index, moveTo]);

  // back on this tab (a hidden page can lose its scroll position on the web), and after the phone turns
  useFocusEffect(
    useCallback(() => {
      moveTo(shown.current, false);
    }, [moveTo]),
  );

  const settle = useCallback((x: number) => {
    if (Date.now() < movingUntil.current) return;
    const i = Math.round(x / width);
    if (Math.abs(x - i * width) > 3) return;
    if (!touched.current) {
      // moved by nothing the reader did: back to the chapter that is open
      if (i !== shown.current) moveTo(shown.current, false);
      return;
    }
    touched.current = false;
    const place = chapters[i];
    if (!place || i === shown.current) return;
    shown.current = i;
    noteChapterOpened(place.book, place.chapter);
    if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined);
  }, [chapters, moveTo, width]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => settle(x), 130);
  }, [settle]);

  return (
    <View style={styles.flex} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {height ? (
        <FlatList
          key={rightToLeft ? 'rtl' : 'ltr'}
          ref={pager}
          data={chapters}
          keyExtractor={(x) => `${x.book}.${x.chapter}`}
          renderItem={({ item, index: i }) => <View style={{ width, height }}>{renderPage(item, i === index)}</View>}
          extraData={renderPage}
          horizontal
          pagingEnabled
          directionalLockEnabled
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          bounces={false}
          initialScrollIndex={index}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          initialNumToRender={1}
          maxToRenderPerBatch={1}
          windowSize={3}
          scrollEventThrottle={32}
          onScroll={onScroll}
          onTouchStart={() => { touched.current = true; }}
          onScrollBeginDrag={() => { touched.current = true; }}
          onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.x)}
          style={styles.flex}
        />
      ) : null}
    </View>
  );
}

interface PageProps {
  book: string;
  chapter: number;
  active: boolean;
  code: string;
  version: Version | undefined;
  palette: Palette;
  readFont: FontId;
  margin: MarginId;
  readMode: boolean;
  audioVerse: number;
  audioWord: number;
  credit: string | undefined;
  autoScroll: boolean;
  speed: number;
  go: (delta: number) => void;
  onSelect: (v: ReaderVerse) => void;
  onScrolled: (y: number, whole: number, view: number, jump: boolean) => void;
  onStopAutoScroll: () => void;
}

const ChapterPage = memo(function ChapterPage({ book, chapter, active, code, version, palette: c, readFont, margin, readMode, audioVerse, audioWord, credit, autoScroll, speed, go, onSelect, onScrolled, onStopAutoScroll }: PageProps) {
  const t = useT();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  // room at the foot for the floating tab bar, and at the top for the floating bar
  const tabSpace = useTabBarSpace(true);
  const topRoom = insets.top + 6 + BAR;
  const readLang = useApp((s) => s.prefs.readLang);
  const scale = useApp((s) => s.prefs.fontScale);
  const spacing = useApp((s) => s.prefs.lineSpacing);
  const showNums = useApp((s) => s.prefs.verseNumbers);
  const marks = useApp((s) => s.marks);
  const focus = useApp((s) => (active ? s.focus : null));
  const parallel = useApp((s) => s.prefs.parallel);
  const secondBook = useAsync(() => (parallel && !isOwn(parallel) ? loadVersionBook(parallel, book) : Promise.resolve(null)), [parallel, book]);
  const text = useChapterText(book, chapter, code);
  const { verses, own, vb, data } = text;
  const rtl = code === 'ar' || version?.dir === 'rtl';
  const font = versionFont(readFont, code, fontFor(code));
  const list = useRef<FlatList<ReaderVerse>>(null);
  const [flash, setFlash] = useState<number | null>(null);
  const offset = useRef(0);
  const sizes = useRef({ whole: 0, view: 0 });
  const tries = useRef(0);
  const aim = useRef({ position: 0.3, room: 0 });
  // until when the page is being moved to a verse: not a finger, and not yet a place the reader has chosen
  const jumpUntil = useRef(0);

  // brings a verse into view, wherever it is in the chapter (position 0: at the top, just under the floating bar)
  const showVerse = useCallback((verse: number, position: number, animated: boolean) => {
    tries.current = 0;
    jumpUntil.current = Date.now() + 900;
    aim.current = { position, room: position === 0 ? topRoom : 0 };
    // its row (a verse with no words in this version has none: the next one that has)
    const row = verses.findIndex((v) => v.n >= verse);
    try {
      list.current?.scrollToIndex({ index: Math.max(0, row < 0 ? verses.length - 1 : row), animated, viewPosition: position, viewOffset: aim.current.room });
    } catch {
      /* the list measures the row first; onScrollToIndexFailed goes on from there */
    }
  }, [topRoom, verses]);

  // a verse to show (from search, readings, saved verses, the helper's sources, Continue)
  useEffect(() => {
    if (!focus || !active || !verses.length || focus.book !== book || focus.chapter !== chapter) return;
    const { verse: v, quiet } = focus;
    setState({ focus: null });
    if (!v || !verses.some((x) => x.n >= v)) return;
    jumpUntil.current = Date.now() + 1200;
    setTimeout(() => {
      showVerse(v, quiet ? 0 : 0.3, !quiet);
      if (!quiet) {
        setFlash(v);
        setTimeout(() => setFlash(null), 2200);
      }
    }, quiet ? 60 : 250);
  }, [focus, active, verses, book, chapter, showVerse]);

  // the first time this chapter is on screen: back to the verse where the reader left it
  const resumed = useRef(false);
  useEffect(() => {
    if (!active || !verses.length || resumed.current) return;
    resumed.current = true;
    jumpUntil.current = Date.now() + 1200;
    const count = verses.length;
    void loadPlace().then(() => {
      if (getState().focus) return;
      const r = getPlace().reading;
      const same = !!r && r.book === book && r.chapter === chapter;
      if (same && r.verse > 1 && r.verse <= count) setTimeout(() => showVerse(r.verse, 0, false), 60);
      else if (!same) rememberVerse(book, chapter, 1);
    });
  }, [active, verses.length, book, chapter, showVerse]);

  // the verse being read aloud stays in view
  useEffect(() => {
    if (active && audioVerse > 0) showVerse(audioVerse, 0.35, true);
  }, [active, audioVerse, showVerse]);

  // auto-scroll, in read mode
  useEffect(() => {
    if (!autoScroll) return undefined;
    const id = setInterval(() => {
      offset.current += SPEEDS[speed] * 2;
      list.current?.scrollToOffset({ offset: offset.current, animated: false });
    }, 33);
    return () => clearInterval(id);
  }, [autoScroll, speed]);

  // (what FlatList holds on to must stay the same, so it reads these from here)
  const live = useRef({ active, book, chapter, count: verses.length, line: topRoom });
  useEffect(() => {
    live.current = { active, book, chapter, count: verses.length, line: topRoom };
  });

  // the verse just below the floating bar is where the reader is, and where going back puts it again (a row half under
  // the bar is not: counting it would move the place up a verse at every return)
  const seen = useRef<{ top: number; bottom: number } | null>(null);
  const rows = useRef(new Map<number, View>());
  const setRow = useCallback((n: number, row: View | null) => {
    if (row) rows.current.set(n, row);
    else rows.current.delete(n);
  }, []);
  const placeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notePlace = useCallback(() => {
    if (placeTimer.current) return;
    const check = () => {
      const wait = jumpUntil.current - Date.now();
      if (wait > 0) {
        placeTimer.current = setTimeout(check, wait);
        return;
      }
      placeTimer.current = null;
      const { active: on, book: b, chapter: ch, line } = live.current;
      if (!on || !seen.current) return;
      const look = (n: number, left: number) => {
        const row = rows.current.get(n);
        if (!row || !left) return;
        row.measureInWindow((_x, y, _w, h) => {
          if (y + h / 2 >= line) rememberVerse(b, ch, n);
          else look(n + 1, left - 1);
        });
      };
      look(seen.current.top, 12);
    };
    placeTimer.current = setTimeout(check, 250);
  }, []);
  useEffect(
    () => () => {
      if (placeTimer.current) clearTimeout(placeTimer.current);
    },
    [],
  );

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    offset.current = contentOffset.y;
    sizes.current = { whole: contentSize.height, view: layoutMeasurement.height };
    if (!live.current.active) return;
    onScrolled(contentOffset.y, contentSize.height, layoutMeasurement.height, Date.now() < jumpUntil.current);
    notePlace();
    if (contentOffset.y + layoutMeasurement.height >= contentSize.height - 2) onStopAutoScroll();
  }, [onScrolled, onStopAutoScroll, notePlace]);

  // reaching the last verse counts the chapter as read (history, reading plan, streak). A neighbouring page exists off
  // screen: what it "shows" counts only once it is the page in view.
  const report = useCallback(() => {
    const { active: on, book: b, chapter: ch, count } = live.current;
    if (on && seen.current && seen.current.bottom === count && count > 0) noteChapterRead(b, ch);
  }, []);
  const onViewable = useCallback(({ viewableItems }: { viewableItems: ViewToken<ReaderVerse>[] }) => {
    const ns = viewableItems.map((x) => x.item.n);
    if (!ns.length) return;
    seen.current = { top: Math.min(...ns), bottom: Math.max(...ns) };
    report();
    notePlace();
  }, [report, notePlace]);
  useEffect(() => {
    if (!active) return;
    report();
    notePlace();
    onScrolled(offset.current, sizes.current.whole, sizes.current.view, true);
  }, [active, onScrolled, report, notePlace]);

  const renderItem = useCallback(
    ({ item }: { item: ReaderVerse }) => (
      <VerseRow
        verse={item}
        text={verseText(item, code)}
        second={parallel && parallel !== code ? (isOwn(parallel) ? verseText(item, parallel) : secondBook.data?.chapters[chapter - 1]?.[item.n - 1] || '') : ''}
        secondFont={parallel ? versionFont(readFont, parallel, fontFor(parallel)) : undefined}
        rtl={rtl}
        font={font}
        base={code === 'ar' ? 21 : 19}
        scale={scale}
        spacing={spacing}
        showNum={showNums}
        mark={marks[markKey(book, chapter, item.n)]}
        speaking={audioVerse === item.n}
        word={audioVerse === item.n ? audioWord : -1}
        flash={flash === item.n}
        palette={c}
        rowRef={setRow}
        onPress={onSelect}
      />
    ),
    [code, rtl, font, scale, spacing, showNums, marks, book, chapter, audioVerse, audioWord, flash, c, onSelect, setRow, parallel, secondBook.data, readFont],
  );

  const bookName = own ? bookById(book)?.[lang] : vb?.name || bookById(book)?.[lang];
  const title = bookName ? `${bookName} ${chapter}` : '';
  const header = useMemo(
    () => (
      <View style={styles.head}>
        <Text style={[styles.headTitle, { color: c.tint, fontFamily: code === 'ar' ? 'Amiri_700Bold' : font ? 'CrimsonPro_600SemiBold' : undefined, writingDirection: rtl ? 'rtl' : 'ltr' }]}>{title}</Text>
        <Text style={[styles.ornament, { color: c.gold }]}>✦ ✦ ✦</Text>
        {!own && version ? <Text style={[styles.edition, { color: c.muted }]}>{version.ed ? version.ed[lang] : version.title}</Text> : null}
      </View>
    ),
    [c, code, font, rtl, title, own, version, lang],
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
        {credit ? <Text style={[styles.credit, { color: c.muted }]}>♪ {credit}</Text> : null}
        {!own && version ? <Text style={[styles.credit, { color: c.muted }]}>{version.licence}</Text> : null}
      </View>
    ),
    [c, t, lang, go, book, chapter, credit, own, version, readMode, readLang],
  );

  if (text.loading && !data) return <Loading />;
  if (text.error && !data) return <ErrorView error={text.error} onRetry={text.reload} />;
  // loaded, but nothing came: never a spinner that does not end
  if (!data) return <ErrorView error={new Error(t('notFound'))} onRetry={text.reload} />;
  if (text.vError && !vb) return <ErrorView error={text.vError} onRetry={text.vReload} />;
  if (text.missing) {
    return (
      <View style={styles.missing}>
        <Text style={[styles.missingText, { color: c.muted }]}>{t('notInVersion')}</Text>
        <Button title={t('readInOwn')} icon="book" onPress={() => setPrefs({ version: '' })} />
      </View>
    );
  }
  if (!own && !vb) return <Loading />;
  return (
    <FlatList
      ref={list}
      data={verses}
      keyExtractor={(v) => String(v.n)}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      contentContainerStyle={[styles.listPad, wide, { paddingTop: topRoom, paddingHorizontal: MARGINS[margin].reader }, !readMode && { paddingBottom: tabSpace }]}
      onViewableItemsChanged={onViewable}
      viewabilityConfig={VIEWABLE}
      onScroll={onScroll}
      onScrollBeginDrag={() => {
        jumpUntil.current = 0;
        onStopAutoScroll();
      }}
      scrollEventThrottle={64}
      onScrollToIndexFailed={(e) => {
        if (tries.current++ > 8) return;
        jumpUntil.current = Date.now() + 900;
        list.current?.scrollToOffset({ offset: e.averageItemLength * e.index, animated: false });
        setTimeout(() => list.current?.scrollToIndex({ index: e.index, animated: false, viewPosition: aim.current.position, viewOffset: aim.current.room }), 120);
      }}
      initialNumToRender={active ? 30 : 12}
      windowSize={11}
    />
  );
});

// the verse's words (split at spaces, as the recording's word timings count them) with the one being read marked
function wordsWithNow(text: string, now: number, style: object) {
  let n = -1;
  return text.split(/(\s+)/).map((part, i) => {
    if (!part || /^\s+$/.test(part)) return part;
    n++;
    return n === now ? <Text key={i} style={style}>{part}</Text> : part;
  });
}

const VerseRow = memo(function VerseRow({ verse, text, second, secondFont, rtl, font, base, scale, spacing, showNum, mark, speaking, word, flash, palette: c, rowRef, onPress }: {
  verse: ReaderVerse; text: string; second: string; secondFont: string | undefined; rtl: boolean; font: string | undefined; base: number; scale: number; spacing: number; showNum: boolean;
  mark?: Mark; speaking: boolean; word: number; flash: boolean; palette: Palette; rowRef: (n: number, row: View | null) => void; onPress: (v: ReaderVerse) => void;
}) {
  const n = verse.n;
  const ref = useCallback((row: View | null) => rowRef(n, row), [rowRef, n]);
  const fs = base * scale;
  const bg = speaking || flash ? c.chip : mark?.hl ? c.highlight[mark.hl] : 'transparent';
  const now = { backgroundColor: c.now, borderRadius: 4 };
  return (
    <Pressable ref={ref} onPress={() => onPress(verse)} accessibilityHint={String(verse.n)} style={({ pressed }) => [styles.verse, { backgroundColor: bg, opacity: pressed ? 0.7 : 1, borderColor: speaking ? c.tint : 'transparent' }]}>
      <Text style={{ color: c.text, fontSize: fs, lineHeight: fs * (rtl ? 1.85 : 1.62) * spacing, textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr', fontFamily: font }}>
        {showNum ? <Text style={{ color: c.verseNum, fontSize: fs * 0.6, fontWeight: '600' }}>{verse.n} </Text> : null}
        {speaking && word >= 0 && text ? wordsWithNow(text, word, now) : text || '—'}
        {mark?.bm ? <Text style={{ color: c.tint, fontSize: fs * 0.7 }}>  ★</Text> : null}
        {mark?.note ? <Text style={{ color: c.gold, fontSize: fs * 0.7 }}>  ✎</Text> : null}
      </Text>
      {second ? (
        <Text style={{ color: c.muted, fontSize: fs * 0.82, lineHeight: fs * 1.45 * spacing, marginTop: 3, textAlign: RTL_LETTERS.test(second) ? 'right' : 'left', writingDirection: RTL_LETTERS.test(second) ? 'rtl' : 'ltr', fontFamily: secondFont }}>{second}</Text>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0 },
  top: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  round: { width: BAR, height: BAR, alignItems: 'center', justifyContent: 'center' },
  barRow: { flexDirection: 'row', alignItems: 'center', height: BAR - 2 },
  arrow: { width: 40, height: BAR - 2, alignItems: 'center', justifyContent: 'center' },
  barTitle: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, height: BAR - 2 },
  barText: { fontSize: 15.5, fontWeight: '700', flexShrink: 1 },
  progressTrack: { height: 2, marginHorizontal: 18 },
  progress: { height: 2, borderRadius: 1 },
  listPad: { paddingHorizontal: 14, paddingBottom: 40 },
  head: { alignItems: 'center', paddingTop: 18, paddingBottom: 14 },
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
