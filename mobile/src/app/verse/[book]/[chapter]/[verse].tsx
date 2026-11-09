// One verse's explanation by each pastor, in Arabic or (where published) English.
import { Text } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Html } from '@/components/Html';
import { Icon } from '@/components/Icon';
import { PastorPicker } from '@/components/PastorPicker';
import { lookFont, ReadingSurface, useLook } from '@/components/Reading';
import { Button, Empty, ErrorView, Loading, Page } from '@/components/ui';
import { authorName, bookById, loadChapter, verseExplanations } from '@/engine';
import { useAppTheme, useAsync, useLang, useT } from '@/lib/hooks';
import { MARGINS } from '@/lib/look';
import { plainText, usePage } from '@/lib/page';
import { t as translate } from '@/lib/i18n';
import { focusPassage, setPrefs, useApp } from '@/lib/store';

export default function VerseExplanationScreen() {
  const p = useLocalSearchParams<{ book: string; chapter: string; verse: string; author?: string }>();
  const book = String(p.book);
  const chapter = Number(p.chapter);
  const verse = Number(p.verse);
  // the explanation is a reading page: the reading look's colours, paper, font and margins (the header keeps the theme's)
  const look = useLook();
  const c = look.c;
  const app = useAppTheme();
  const t = useT();
  const lang = useLang();
  const prefAuthor = useApp((s) => s.prefs.author);
  const exLang = useApp((s) => s.prefs.exLang);
  const readLang = useApp((s) => s.prefs.readLang);
  const bk = bookById(book);
  const { data, error, loading, reload } = useAsync(() => Promise.all([verseExplanations(book, chapter, verse), loadChapter(book, chapter)]), [book, chapter, verse]);
  const list = useMemo(() => (data ? data[0].filter((x) => x.ar || x.en) : []), [data]);
  // the pastor picked here, else the preferred one, else the first who explains this passage
  const [picked, setAuthor] = useState<string | null>(p.author ?? null);
  const has = (a: string | null) => list.some((x) => x.author === a);
  const author = (has(picked) ? picked : has(prefAuthor) ? prefAuthor : list[0]?.author) ?? prefAuthor;

  const ref = `${bk ? bk[lang] : book} ${chapter}:${verse}`;
  const v = data?.[1]?.verses[verse - 1];
  const rec = list.find((x) => x.author === author);
  const seg = rec ? (exLang === 'en' && rec.en ? rec.en : rec.ar) : null;
  const englishMissing = exLang === 'en' && rec && !rec.en;
  const vText = v ? (readLang === 'ar' ? v.ar : v.en) : '';
  const segHtml = seg?.html || '';
  const pageInfo = useMemo(
    () => (vText || segHtml ? { title: `${ref}${rec ? ` — ${authorName(rec.author, lang)}` : ''}`, book, chapter, verse, text: [vText, plainText(segHtml)].filter(Boolean).join('\n\n') } : null),
    [vText, segHtml, ref, rec, lang, book, chapter, verse],
  );
  usePage(pageInfo);

  return (
    <>
      <Stack.Screen
        options={{
          title: ref,
          headerRight: () => (
            <Pressable onPress={() => router.push({ pathname: '/share', params: { book, chapter: String(chapter), verse: String(verse) } })} hitSlop={10} accessibilityLabel={t('share')}>
              <Icon name="share" color={app.tint} />
            </Pressable>
          ),
        }}
      />
      <ReadingSurface look={look} screen>
      <Page clear gutter={MARGINS[look.margin].page}>
        {v ? (
          <Pressable onPress={() => { focusPassage(book, chapter, verse); router.navigate('/bible'); }} style={[styles.quote, { borderColor: c.gold, backgroundColor: c.chip }]}>
            <Text style={{ color: c.text, fontSize: 19, lineHeight: readLang === 'ar' ? 34 : 29, textAlign: readLang === 'ar' ? 'right' : 'left', fontFamily: lookFont(look, readLang === 'ar', 'bible') }}>
              <Text style={{ color: c.verseNum, fontWeight: '700', fontSize: 13 }}>{verse} </Text>
              {readLang === 'ar' ? v.ar : v.en}
            </Text>
          </Pressable>
        ) : null}

        {loading && !data ? <Loading /> : error ? <ErrorView error={error} onRetry={reload} /> : !list.length ? (
          <Empty text={t('noExplanation')} />
        ) : (
          <>
            <PastorPicker authors={list.map((x) => x.author)} author={author} onAuthor={(a) => { setAuthor(a); setPrefs({ author: a }); }} exLang={exLang} onLang={(l) => setPrefs({ exLang: l })} />
            {englishMissing ? <Text style={[styles.note, { color: c.muted }]}>{t(rec.hasChapter.en ? 'enNotMarked' : 'arabicOnly')}</Text> : null}
            {seg ? (
              <>
                {seg.verses[0] !== seg.verses[1] ? <Text style={[styles.note, { color: c.muted }]}>{t('explainedWith', { r: `${seg.verses[0]}–${seg.verses[1]}` })}</Text> : null}
                <Html html={seg.html} />
              </>
            ) : (
              <Empty text={t('noExplanation')} />
            )}
          </>
        )}

        <View style={styles.actions}>
          <Button title={t('wholeChapter')} icon="sparkles" kind="soft" onPress={() => router.push({ pathname: '/explain/[book]/[chapter]', params: { book, chapter: String(chapter) } })} />
          <Button title={t('askVerse')} icon="ask" kind="ghost" onPress={() => router.push({ pathname: '/(tabs)/ask', params: { q: translate(exLang, 'askVerseQ', { v: verse, b: bk ? bk[exLang] : book, c: chapter }), book, chapter: String(chapter), verse: String(verse) } })} />
        </View>
      </Page>
      </ReadingSurface>
    </>
  );
}

const styles = StyleSheet.create({
  quote: { borderLeftWidth: 4, borderRightWidth: 4, borderRadius: 12, padding: 14, marginBottom: 16 },
  note: { fontSize: 14, marginBottom: 10, lineHeight: 20 },
  actions: { gap: 10, marginTop: 24 },
});
