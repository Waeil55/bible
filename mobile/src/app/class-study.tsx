// What the class studies now (?id=class): a Bible passage with the Fathers' explanations (tap a verse for its own), an
// Agpeya hour, the Synaxarium of a day, or a chapter of a church book, as the teacher chose it (class-pick.tsx).
import { Text } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useButtonsRoom } from '@/components/AskFab';
import { studyIcon, studyTitle, useClassAccess } from '@/components/church/classroom';
import { Html } from '@/components/Html';
import { Icon } from '@/components/Icon';
import { PastorPicker } from '@/components/PastorPicker';
import { Button, Empty, ErrorView, Loading, SectionTitle, wide } from '@/components/ui';
import { authorName, bookById, chapterExplanations, loadChapter, synaxarium } from '@/engine';
import { enc, getJSON } from '@/lib/api';
import { askHelper } from '@/lib/askHelper';
import { classActivity, type Study } from '@/lib/classroom';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { plainText, usePage } from '@/lib/page';
import { openPassage, openVerseRef } from '@/lib/refs';
import { setPrefs, useApp } from '@/lib/store';
import { bibleFont } from '@/lib/theme';
import type { AgpeyaHour, LibraryBook } from '@/lib/types';

export default function ClassStudyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const classId = String(id);
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const room = useButtonsRoom();
  const access = useClassAccess(classId);
  const study = access.data?.k.study as Study | null | undefined;
  // opening the study counts for the student (points, the streak), once a day
  useEffect(() => {
    if (access.data && access.data.canRead && !access.data.lead && study) void classActivity(classId, 'study').catch(() => undefined);
  }, [access.data, classId, study]);

  if (access.error && !access.data) return <ErrorView error={access.error} onRetry={access.reload} />;
  if (!access.data) return <Loading />;
  const { k, lead, canRead } = access.data;
  const title = study ? studyTitle(study, lang) : t('crStudy');

  return (
    <>
      <Stack.Screen options={{ title: k.title }} />
      <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[st.pad, wide, { paddingBottom: Math.max(48, room) }]}>
        {!canRead ? (
          <Empty text={t('clLocked')} />
        ) : !study ? (
          <>
            <Empty text={t('crNoStudy')} />
            {lead ? <Button title={t('crChooseStudy')} icon="plus" onPress={() => router.push({ pathname: '/class-pick', params: { id: classId } })} /> : null}
          </>
        ) : (
          <>
            <View style={[st.head, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <Icon name={studyIcon(study)} color={c.gold} size={22} />
              <Text style={[st.title, { color: c.text }, align]}>{title}</Text>
            </View>
            {study.note ? (
              <View style={[st.note, { backgroundColor: c.chip, borderColor: c.gold }]}>
                <Text style={[{ color: c.muted, fontSize: 12.5, fontWeight: '700' }, align]}>{t('crNote')}</Text>
                <Text style={[{ color: c.text, fontSize: 16, lineHeight: 24 }, align]}>{study.note}</Text>
              </View>
            ) : null}
            {study.kind === 'bible' && study.book && study.chapter ? <BibleStudy study={study} /> : null}
            {study.kind === 'agpeya' && study.hour ? <AgpeyaStudy hour={study.hour} /> : null}
            {study.kind === 'saint' ? <SaintStudy m={study.m} d={study.d} /> : null}
            {study.kind === 'book' && study.bookId ? <BookStudy bookId={study.bookId} n={study.n || 1} lang={study.lang || lang} /> : null}
            {lead ? (
              <View style={[st.tools, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <Button title={t('crChangeStudy')} icon="edit" kind="soft" small onPress={() => router.push({ pathname: '/class-pick', params: { id: classId } })} />
                {study.kind === 'bible' ? <Button title={t('crMakeQuizFrom')} icon="bolt" kind="soft" small onPress={() => router.push({ pathname: '/class-quiz-edit', params: { id: classId, from: 'study' } })} /> : null}
                {study.kind === 'bible' ? <Button title={t('crMakeCardsFrom')} icon="cards" kind="soft" small onPress={() => router.push({ pathname: '/class-cards', params: { id: classId, from: 'study' } })} /> : null}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </>
  );
}

/** The passage's verses in the reading language, then the Fathers' explanation of the chapter; a verse opens its own. */
function BibleStudy({ study }: { study: Study }) {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const readLang = useApp((s) => s.prefs.readLang);
  const prefAuthor = useApp((s) => s.prefs.author);
  const exLang = useApp((s) => s.prefs.exLang);
  const book = study.book as string;
  const chapter = study.chapter as number;
  const { data, error, loading, reload } = useAsync(() => Promise.all([loadChapter(book, chapter), chapterExplanations(book, chapter)]), [book, chapter]);
  const [picked, setAuthor] = useState<string | null>(null);
  const list = useMemo(() => (data ? data[1] : []), [data]);
  const has = (a: string | null) => list.some((x) => x.author === a);
  const author = (has(picked) ? picked : has(prefAuthor) ? prefAuthor : list[0]?.author) ?? prefAuthor;
  const rec = list.find((x) => x.author === author);
  const html = rec ? (exLang === 'en' && rec.en ? rec.en.html : rec.ar.html) : '';
  const verses = useMemo(() => {
    const all = data?.[0]?.verses || [];
    const from = study.from || 1;
    const to = study.to || all.length;
    return all.filter((v) => v.n >= from && v.n <= to);
  }, [data, study.from, study.to]);
  const ar = readLang === 'ar';
  const vText = verses.map((v) => `${v.n} ${ar ? v.ar : v.en}`).join('\n');
  const pageInfo = useMemo(() => (vText ? { title: studyTitle(study, lang), book, chapter, verse: study.from || null, text: [vText, html ? plainText(html).slice(0, 3000) : ''].filter(Boolean).join('\n\n') } : null), [vText, html, study, lang, book, chapter]);
  usePage(pageInfo);
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorView error={error} onRetry={reload} />;
  return (
    <>
      <SectionTitle>{t('crVerses')}</SectionTitle>
      <Text style={[{ color: c.muted, fontSize: 13, marginBottom: 6 }, align]}>{t('crTapVerse')}</Text>
      <View style={[st.verses, { backgroundColor: c.card, borderColor: c.border }]}>
        {verses.map((v) => (
          <Pressable key={v.n} onPress={() => router.push({ pathname: '/verse/[book]/[chapter]/[verse]', params: { book, chapter: String(chapter), verse: String(v.n) } })} style={({ pressed }) => [st.verse, { flexDirection: ar ? 'row-reverse' : 'row', opacity: pressed ? 0.6 : 1 }]}>
            <Text style={[st.vn, { color: c.verseNum }]}>{v.n}</Text>
            <Text style={[st.vt, { color: c.text, fontFamily: bibleFont(ar), textAlign: ar ? 'right' : 'left', lineHeight: ar ? 36 : 30 }]}>{ar ? v.ar : v.en}</Text>
          </Pressable>
        ))}
      </View>
      <View style={[st.tools, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Button title={t('crReadInBible')} icon="book" kind="soft" small onPress={() => openPassage(book, chapter, study.from || null)} />
        <Button title={t('crAskAbout')} icon="sparkles" kind="soft" small onPress={() => askHelper(t('summaryQ', { b: bookById(book)?.[lang] || book, c: chapter }), { book, chapter, verse: study.from || null })} />
      </View>
      <SectionTitle>{t('crExplanations')}</SectionTitle>
      {!list.length ? (
        <Empty text={t('noExplanation')} />
      ) : (
        <>
          <PastorPicker authors={list.map((x) => x.author)} author={author} onAuthor={(a) => { setAuthor(a); setPrefs({ author: a }); }} exLang={exLang} onLang={(l) => setPrefs({ exLang: l })} />
          {exLang === 'en' && rec && !rec.en ? <Text style={[{ color: c.muted, fontSize: 14, marginBottom: 8 }, align]}>{t('arabicOnly')}</Text> : null}
          <Text style={[{ color: c.muted, fontSize: 13, marginBottom: 6 }, align]}>{authorName(author, lang)}</Text>
          <Html html={html} onRef={openVerseRef} />
        </>
      )}
    </>
  );
}

function AgpeyaStudy({ hour }: { hour: string }) {
  const t = useT();
  const readLang = useApp((s) => s.prefs.readLang);
  const { data, error, loading, reload } = useAsync(() => getJSON<AgpeyaHour>(`agpeya/${readLang}/${enc(hour)}.json`), [readLang, hour]);
  const pageInfo = useMemo(() => (data ? { title: `${t('agpeya')} · ${data.title}`, text: plainText(data.html).slice(0, 6000) } : null), [data, t]);
  usePage(pageInfo);
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorView error={error || new Error(t('crNoText'))} onRetry={reload} />;
  return (
    <>
      <SectionTitle>{data.title}</SectionTitle>
      <Html html={data.html} />
      <Button title={t('agpeya')} icon="agpeya" kind="soft" small onPress={() => router.push({ pathname: '/agpeya/[hour]', params: { hour } })} />
    </>
  );
}

function SaintStudy({ m, d }: { m?: number; d?: number }) {
  const c = useTheme();
  const t = useT();
  const readLang = useApp((s) => s.prefs.readLang);
  const ar = readLang === 'ar';
  const { data, error, loading, reload } = useAsync(() => synaxarium(readLang, m && d ? { m, d } : {}), [readLang, m, d]);
  const pageInfo = useMemo(() => (data ? { title: `${t('synaxarium')} · ${data.coptic.d} ${data.coptic.month}`, text: data.saints.map((s) => `${s.title}\n${s.paras.join('\n')}`).join('\n\n').slice(0, 6000) } : null), [data, t]);
  usePage(pageInfo);
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorView error={error || new Error(t('crNoText'))} onRetry={reload} />;
  return (
    <>
      <SectionTitle>{`${data.coptic.d} ${data.coptic.month}`}</SectionTitle>
      {data.saints.map((s, i) => (
        <View key={i} style={[st.saint, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text style={[st.saintTitle, { color: c.text, textAlign: ar ? 'right' : 'left', fontFamily: ar ? 'Amiri_700Bold' : 'CrimsonPro_600SemiBold' }]}>{s.title}</Text>
          {s.paras.map((p, j) => <Text key={j} selectable style={[{ color: c.text, fontSize: 16, lineHeight: 26, textAlign: ar ? 'right' : 'left' }]}>{p}</Text>)}
        </View>
      ))}
      <Button title={t('synaxarium')} icon="saint" kind="soft" small onPress={() => router.push({ pathname: '/readings', params: { tab: 'syn' } })} />
    </>
  );
}

function BookStudy({ bookId, n, lang }: { bookId: string; n: number; lang: 'ar' | 'en' }) {
  const c = useTheme();
  const t = useT();
  const book = useAsync(() => getJSON<LibraryBook>(`library/${lang}/${enc(bookId)}/book.json`), [bookId, lang]);
  const ch = useAsync(() => getJSON<{ t: string; html: string }>(`library/${lang}/${enc(bookId)}/${n}.json`), [bookId, lang, n]);
  const pageInfo = useMemo(() => (ch.data ? { title: [book.data?.t, ch.data.t].filter(Boolean).join(' — '), text: plainText(ch.data.html).slice(0, 6000) } : null), [ch.data, book.data]);
  usePage(pageInfo);
  if (ch.loading && !ch.data) return <Loading />;
  if (ch.error || !ch.data) return <ErrorView error={ch.error || new Error(t('crNoText'))} onRetry={ch.reload} />;
  return (
    <>
      <SectionTitle>{book.data?.t || t('library')}</SectionTitle>
      <Text style={[st.saintTitle, { color: c.text, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{ch.data.t}</Text>
      <Html html={ch.data.html} onRef={openVerseRef} />
      <Button title={t('library')} icon="library" kind="soft" small onPress={() => router.push({ pathname: '/library/[id]/[n]', params: { id: bookId, n: String(n), lang } })} />
    </>
  );
}

const st = StyleSheet.create({
  pad: { padding: 16, gap: 8 },
  head: { alignItems: 'center', gap: 10 },
  title: { fontSize: 24, fontWeight: '800', flex: 1 },
  note: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 4, marginTop: 4 },
  verses: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 6 },
  verse: { gap: 8, alignItems: 'flex-start' },
  vn: { fontSize: 13, fontWeight: '800', minWidth: 22, paddingTop: 8, textAlign: 'center' },
  vt: { flex: 1, fontSize: 19 },
  tools: { gap: 8, flexWrap: 'wrap', marginTop: 10, marginBottom: 4 },
  saint: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 8, marginBottom: 8 },
  saintTitle: { fontSize: 19, fontWeight: '700' },
});
