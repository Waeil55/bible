// A whole chapter's explanation (chapter 0 = the book's introduction) by each pastor.
import { Text } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';

import { Html } from '@/components/Html';
import { PastorPicker } from '@/components/PastorPicker';
import { ReadingSurface, useLook } from '@/components/Reading';
import { Button, Empty, ErrorView, Loading, Page } from '@/components/ui';
import { authorName, bookById, chapterExplanations } from '@/engine';
import { useAsync, useLang, useT } from '@/lib/hooks';
import { plainText, usePage } from '@/lib/page';
import { MARGINS } from '@/lib/look';
import { setPrefs, useApp } from '@/lib/store';

export default function ChapterExplanationScreen() {
  const p = useLocalSearchParams<{ book: string; chapter: string; author?: string }>();
  const book = String(p.book);
  const chapter = Number(p.chapter);
  // the explanation is a reading page: the reading look's colours, paper, font and margins
  const look = useLook();
  const c = look.c;
  const t = useT();
  const lang = useLang();
  const prefAuthor = useApp((s) => s.prefs.author);
  const exLang = useApp((s) => s.prefs.exLang);
  const bk = bookById(book);
  const { data, error, loading, reload } = useAsync(() => chapterExplanations(book, chapter), [book, chapter]);
  const list = useMemo(() => data || [], [data]);
  // the pastor picked here, else the preferred one, else the first who explains this passage
  const [picked, setAuthor] = useState<string | null>(p.author ?? null);
  const has = (a: string | null) => list.some((x) => x.author === a);
  const author = (has(picked) ? picked : has(prefAuthor) ? prefAuthor : list[0]?.author) ?? prefAuthor;
  const rec = list.find((x) => x.author === author);
  const html = rec ? (exLang === 'en' && rec.en ? rec.en.html : rec.ar.html) : '';
  const title = chapter === 0 ? `${bk ? bk[lang] : book} · ${t('bookIntro')}` : `${bk ? bk[lang] : book} ${chapter}`;
  // (React Compiler keeps this the same object while its parts stay the same)
  const pageInfo = html ? { title: `${title} — ${authorName(author, lang)}`, book, chapter, text: plainText(html) } : null;
  usePage(pageInfo);

  return (
    <>
      <Stack.Screen options={{ title }} />
      <ReadingSurface look={look} screen>
      <Page clear gutter={MARGINS[look.margin].page}>
        {loading && !data ? <Loading /> : error ? <ErrorView error={error} onRetry={reload} /> : !list.length ? <Empty text={t('noExplanation')} /> : (
          <>
            <PastorPicker authors={list.map((x) => x.author)} author={author} onAuthor={(a) => { setAuthor(a); setPrefs({ author: a }); }} exLang={exLang} onLang={(l) => setPrefs({ exLang: l })} />
            {exLang === 'en' && rec && !rec.en ? <Text style={[styles.note, { color: c.muted }]}>{t('arabicOnly')}</Text> : null}
            {rec?.en?.range && exLang === 'en' && rec.en.range.includes('-') ? <Text style={[styles.note, { color: c.muted }]}>{t('explainedWith', { r: rec.en.range.replace('-', '–') })}</Text> : null}
            <Html html={html} />
          </>
        )}
        {chapter !== 0 ? (
          <Button title={t('bookIntro')} kind="soft" icon="info" onPress={() => router.push({ pathname: '/explain/[book]/[chapter]', params: { book, chapter: '0' } })} />
        ) : null}
      </Page>
      </ReadingSurface>
    </>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: 14, marginBottom: 10, lineHeight: 20 },
});
