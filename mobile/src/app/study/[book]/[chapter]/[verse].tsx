// Study one verse: the verses it points to (cross-references), the Hebrew and Greek words behind it, the topics that
// name it, and the same verse in every version the app has.
import { Text } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { memo, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Empty, Loading, Segmented, wide } from '@/components/ui';
import { VerseRef } from '@/components/VerseRef';
import { bookById, loadChapter } from '@/engine';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';
import { loadLexEntry, loadStudyRefs, loadStudyWords, loadTopicsIndex, piecesOf, type LexEntry, type WordKind } from '@/lib/study';
import { bibleFont } from '@/lib/theme';
import { fontFor, isOwn, listVersions, loadVersionBook, type Version } from '@/lib/translations';

type Tab = 'refs' | 'words' | 'topics' | 'versions';
const TABS: Tab[] = ['refs', 'words', 'topics', 'versions'];

type Row =
  | { k: 'head'; t: string }
  | { k: 'note'; t: string }
  | { k: 'ref'; id: string }
  | { k: 'outline'; verse: number; t: string }
  | { k: 'tagged'; title: string; text: string; kind: WordKind; rtl: boolean }
  | { k: 'original'; title: string; code: string; rtl: boolean }
  | { k: 'word'; n: number; word: string; kind: WordKind }
  | { k: 'topic'; n: number; name: string }
  | { k: 'version'; v: Version };

export default function StudyScreen() {
  const p = useLocalSearchParams<{ book: string; chapter: string; verse: string; tab?: string }>();
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const arabic = useApp((s) => s.prefs.readLang) === 'ar';
  const book = String(p.book);
  const chapter = Number(p.chapter);
  const [verse, setVerse] = useState(Number(p.verse) || 1);
  const [tab, setTab] = useState<Tab>(TABS.includes(p.tab as Tab) ? (p.tab as Tab) : 'refs');
  const bk = bookById(book);
  const kind: WordKind = bk?.testament === 'NT' ? 'G' : 'H';
  const ref = `${bk ? bk[lang] : book} ${chapter}:${verse}`;

  const text = useAsync(() => loadChapter(book, chapter), [book, chapter]);
  const verses = text.data?.verses || [];
  const shown = verses.find((v) => v.n === verse);
  const covered = bk?.testament !== 'DC';
  const refs = useAsync(() => (covered ? loadStudyRefs(book, chapter) : Promise.resolve(null)), [covered, book, chapter]);
  const words = useAsync(() => (covered ? loadStudyWords(book, chapter) : Promise.resolve(null)), [covered, book, chapter]);
  const topics = useAsync(() => (tab === 'topics' ? loadTopicsIndex() : Promise.resolve(null)), [tab]);
  const versions = useAsync(() => (tab === 'versions' ? listVersions() : Promise.resolve(null)), [tab]);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    if (tab === 'versions') {
      for (const v of versions.data || []) out.push({ k: 'version', v });
      return out;
    }
    if (!covered) return [{ k: 'note', t: t('stNotHere') }];
    if (tab === 'words' ? words.error && !words.data : refs.error && !refs.data) return [{ k: 'note', t: t('offlineError') }];
    if (tab === 'refs') {
      const groups = refs.data?.v[verse] || [];
      // the words each group is about are English: an Arabic reader gets the references alone
      if (arabic) for (const g of groups) for (const id of g[1]) out.push({ k: 'ref', id });
      else {
        for (const g of groups) {
          if (g[0]) out.push({ k: 'head', t: g[0] });
          for (const id of g[1]) out.push({ k: 'ref', id });
        }
      }
      if (!out.length && !refs.loading) out.push({ k: 'note', t: t('stNoRefs') });
      if (!arabic && refs.data?.o.length) {
        out.push({ k: 'head', t: t('stOutline') });
        for (const [n, line] of refs.data.o) out.push({ k: 'outline', verse: n, t: line });
      }
      return out;
    }
    if (tab === 'words') {
      const english = words.data?.e[verse];
      const greek = words.data?.g?.[verse];
      out.push({ k: 'note', t: t('stWordsNote') });
      if (english) out.push({ k: 'tagged', title: t('stKjv'), text: english, kind, rtl: false });
      if (greek) out.push({ k: 'tagged', title: t('stGreek'), text: greek, kind, rtl: false });
      else if (kind === 'G') out.push({ k: 'original', title: t('stGreek'), code: 'grc', rtl: false });
      if (kind === 'H') {
        out.push({ k: 'original', title: t('stHebrew'), code: 'he', rtl: true });
        out.push({ k: 'original', title: t('stSeptuagint'), code: 'grc', rtl: false });
      }
      const seen = new Set<number>();
      for (const piece of piecesOf(english || '')) {
        if (piece.n == null || seen.has(piece.n)) continue;
        seen.add(piece.n);
        out.push({ k: 'word', n: piece.n, word: piece.text, kind });
      }
      return out;
    }
    const numbers = refs.data?.t[verse] || [];
    for (const n of numbers) out.push({ k: 'topic', n, name: topics.data?.names[n] || '' });
    if (!numbers.length && !refs.loading) out.push({ k: 'note', t: t('stNoTopics') });
    return out;
  }, [tab, verse, refs.data, refs.loading, refs.error, words.data, words.error, topics.data, versions.data, covered, arabic, kind, t]);

  const waiting = (tab === 'refs' && refs.loading) || (tab === 'words' && words.loading) || (tab === 'topics' && (refs.loading || topics.loading)) || (tab === 'versions' && versions.loading);
  const align = rtl ? 'right' : 'left';

  const renderItem = ({ item }: { item: Row }) => {
    switch (item.k) {
      case 'head':
        return <Text style={[styles.head, { color: c.tint, textAlign: align }]}>{item.t}</Text>;
      case 'note':
        return <Text style={[styles.note, { color: c.muted, textAlign: align }]}>{item.t}</Text>;
      case 'ref':
        return <VerseRef id={item.id} />;
      case 'outline':
        return (
          <Pressable onPress={() => setVerse(item.verse)} accessibilityRole="button" style={[styles.outline, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Text style={[styles.outlineN, { color: c.tint }]}>{item.verse}</Text>
            <Text style={[styles.flex, { color: c.text, fontSize: 15, textAlign: align }]}>{item.t}</Text>
          </Pressable>
        );
      case 'tagged':
        return <TaggedVerse title={item.title} text={item.text} kind={item.kind} />;
      case 'original':
        return <OriginalVerse title={item.title} code={item.code} rtl={item.rtl} book={book} chapter={chapter} verse={verse} />;
      case 'word':
        return <WordRow n={item.n} word={item.word} kind={item.kind} />;
      case 'topic':
        return (
          <Pressable onPress={() => router.push({ pathname: '/topics/[n]', params: { n: String(item.n) } })} accessibilityRole="button" style={({ pressed }) => [styles.line, { backgroundColor: c.card, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row', opacity: pressed ? 0.7 : 1 }]}>
            <Icon name="topics" size={18} color={c.tint} />
            <Text style={[styles.flex, { color: c.text, fontSize: 16, fontWeight: '600', textAlign: align }]}>{item.name}</Text>
            <Icon name={rtl ? 'left' : 'right'} size={13} color={c.muted} />
          </Pressable>
        );
      case 'version':
        return <VersionVerse v={item.v} book={book} chapter={chapter} verse={verse} />;
    }
  };

  const header = (
    <View style={styles.top}>
      <View style={[styles.verseBar, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Pressable onPress={() => setVerse((n) => Math.max(1, n - 1))} disabled={verse <= 1} accessibilityRole="button" accessibilityLabel={t('stPrevVerse')} style={[styles.step, { backgroundColor: c.chip, opacity: verse <= 1 ? 0.4 : 1 }]}>
          <Icon name={rtl ? 'right' : 'left'} size={16} color={c.tint} />
        </Pressable>
        <Text style={[styles.flex, styles.ref, { color: c.tint }]}>{ref}</Text>
        <Pressable onPress={() => setVerse((n) => Math.min(verses.length || n, n + 1))} disabled={!!verses.length && verse >= verses.length} accessibilityRole="button" accessibilityLabel={t('stNextVerse')} style={[styles.step, { backgroundColor: c.chip, opacity: verses.length && verse >= verses.length ? 0.4 : 1 }]}>
          <Icon name={rtl ? 'left' : 'right'} size={16} color={c.tint} />
        </Pressable>
      </View>
      {shown ? (
        <Text style={[styles.verse, { color: c.text, textAlign: arabic ? 'right' : 'left', writingDirection: arabic ? 'rtl' : 'ltr', fontFamily: bibleFont(arabic) }]}>{arabic ? shown.ar : shown.en}</Text>
      ) : null}
      <Segmented value={tab} onChange={setTab} options={[{ value: 'refs' as Tab, label: t('stTabRefs') }, { value: 'words' as Tab, label: t('stTabWords') }, { value: 'topics' as Tab, label: t('stTabTopics') }, { value: 'versions' as Tab, label: t('stTabVersions') }]} />
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: t('studyVerse') }} />
      <FlatList
        style={{ backgroundColor: c.bg }}
        contentContainerStyle={[styles.pad, wide]}
        data={rows}
        keyExtractor={(r, i) => `${tab}-${verse}-${r.k}-${i}`}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={waiting ? <Loading /> : <Empty text={t('noResults')} />}
        ListFooterComponent={tab === 'versions' || !covered ? null : <Text style={[styles.about, { color: c.muted, textAlign: align }]}>{t('stAbout')}</Text>}
        initialNumToRender={10}
        windowSize={7}
      />
    </>
  );
}

/** A verse whose numbered words can be tapped. */
const TaggedVerse = memo(function TaggedVerse({ title, text, kind }: { title: string; text: string; kind: WordKind }) {
  const c = useTheme();
  const lang = useLang();
  return (
    <View style={[styles.block, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.blockTitle, { color: c.muted, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{title}</Text>
      <Text style={[styles.original, { color: c.text, textAlign: 'left', writingDirection: 'ltr' }]}>
        {piecesOf(text).map((w, i) => (w.n == null ? w.text : (
          <Text key={i} onPress={() => router.push({ pathname: '/word/[id]', params: { id: `${kind}${w.n}` } })} accessibilityRole="link" style={{ color: c.tint, textDecorationLine: 'underline' }}>{w.text}</Text>
        )))}
      </Text>
    </View>
  );
});

/** The verse in Hebrew or Greek, from the versions the app already has. */
const OriginalVerse = memo(function OriginalVerse({ title, code, rtl, book, chapter, verse }: { title: string; code: string; rtl: boolean; book: string; chapter: number; verse: number }) {
  const c = useTheme();
  const lang = useLang();
  const { data } = useAsync(() => loadVersionBook(code, book), [code, book]);
  const words = data?.chapters[chapter - 1]?.[verse - 1];
  if (!words) return null;
  return (
    <View style={[styles.block, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.blockTitle, { color: c.muted, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{title}</Text>
      <Text style={[styles.original, { color: c.text, textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr', fontFamily: fontFor(code) }]}>{words}</Text>
    </View>
  );
});

/** One word of the verse: the English, the word behind it, and the start of its meaning. */
const WordRow = memo(function WordRow({ n, word, kind }: { n: number; word: string; kind: WordKind }) {
  const c = useTheme();
  const lang = useLang();
  const rtl = lang === 'ar';
  const { data } = useAsync<LexEntry | null>(() => loadLexEntry(kind, n), [kind, n]);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/word/[id]', params: { id: `${kind}${n}` } })}
      accessibilityRole="button"
      style={({ pressed }) => [styles.word, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}>
      <View style={styles.wordTop}>
        <Text style={[styles.wordEn, { color: c.text }]}>{word}</Text>
        <Text style={[styles.wordOrig, { color: c.tint }]}>{data ? data.w || data.x : ''}</Text>
        <Text style={[styles.wordNum, { color: c.muted }]}>{kind}{n}</Text>
      </View>
      {data ? <Text numberOfLines={2} style={{ color: c.muted, fontSize: 13.5, lineHeight: 19, textAlign: rtl ? 'left' : 'left', writingDirection: 'ltr' }}>{data.d}</Text> : null}
    </Pressable>
  );
});

/** The verse in one version; it reads that version's book only when the row comes on screen. */
const VersionVerse = memo(function VersionVerse({ v, book, chapter, verse }: { v: Version; book: string; chapter: number; verse: number }) {
  const c = useTheme();
  const lang = useLang();
  const own = isOwn(v.code);
  const base = useAsync(() => (own ? loadChapter(book, chapter) : Promise.resolve(null)), [own, book, chapter]);
  const other = useAsync(() => (own ? Promise.resolve(null) : loadVersionBook(v.code, book)), [own, v.code, book]);
  const line = own ? base.data?.verses.find((x) => x.n === verse) : null;
  const words = own ? (line ? (v.code === 'ar' ? line.ar : line.en) : '') : other.data?.chapters[chapter - 1]?.[verse - 1] || '';
  const rtl = v.code === 'ar' || v.dir === 'rtl';
  if (!words && !base.loading && !other.loading) return null;
  return (
    <View style={[styles.block, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text numberOfLines={1} style={[styles.blockTitle, { color: c.muted, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{[v.name, v[lang]].filter(Boolean).join(' · ')}</Text>
      <Text style={[styles.original, { color: c.text, textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr', fontFamily: fontFor(v.code) }]}>{words || '…'}</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: 16, paddingBottom: 56 },
  top: { gap: 12, marginBottom: 14 },
  verseBar: { alignItems: 'center', gap: 10 },
  step: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  ref: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  verse: { fontSize: 19, lineHeight: 31 },
  head: { fontSize: 15, fontWeight: '800', marginTop: 12, marginBottom: 8 },
  note: { fontSize: 13.5, lineHeight: 20, marginBottom: 10 },
  outline: { gap: 10, paddingVertical: 7, alignItems: 'flex-start' },
  outlineN: { fontWeight: '800', minWidth: 26, textAlign: 'center', fontSize: 15 },
  line: { alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, marginBottom: 8 },
  block: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginBottom: 10, gap: 6 },
  blockTitle: { fontSize: 12.5, fontWeight: '700' },
  original: { fontSize: 18, lineHeight: 30 },
  word: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 8, gap: 4 },
  wordTop: { flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' },
  wordEn: { fontSize: 16, fontWeight: '700' },
  wordOrig: { fontSize: 17, fontWeight: '600' },
  wordNum: { fontSize: 12, marginLeft: 'auto' },
  about: { fontSize: 12, lineHeight: 18, marginTop: 14 },
});
