// The teacher chooses what the class studies (?id=class): a Bible passage (book, chapter, from–to), an Agpeya hour,
// a day of the Synaxarium, or a chapter of a church book from the Library, with a word to the class. The choice opens
// for every student inside the class (class-study.tsx).
import { Text } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useClassAccess } from '@/components/church/classroom';
import { Icon } from '@/components/Icon';
import { Button, Chip, ChipRow, Empty, ErrorView, Field, Loading, SectionTitle, Segmented, wide } from '@/components/ui';
import { bookById, coptic, getBooks, loadChapter } from '@/engine';
import { enc, getJSON } from '@/lib/api';
import { findBooks } from '@/lib/chapters';
import { setStudy, type Study, type StudyKind } from '@/lib/classroom';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';
import type { AgpeyaHourInfo, LibraryBook, LibraryCatalog } from '@/lib/types';

export default function ClassPickScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const classId = String(id);
  const t = useT();
  const access = useClassAccess(classId);
  if (access.error && !access.data) return <ErrorView error={access.error} onRetry={access.reload} />;
  if (!access.data) return <Loading />;
  if (!access.data.lead) return <Empty text={t('clTeacherTools')} />;
  return <Picker classId={classId} current={(access.data.k.study as Study | null | undefined) || null} />;
}

/** Today in the Coptic calendar, for the Synaxarium's default day. */
function todayCoptic(): { m: number; d: number } {
  const d = new Date();
  return coptic().toCoptic({ y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() });
}

function Picker({ classId, current }: { classId: string; current: Study | null }) {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const readLang = useApp((s) => s.prefs.readLang);
  // starts from what the class studies now
  const [kind, setKind] = useState<StudyKind>(current?.kind || 'bible');
  const [note, setNote] = useState(current?.note || '');
  const [busy, setBusy] = useState(false);
  // the Bible passage
  const [bookQ, setBookQ] = useState('');
  const [book, setBook] = useState<string>(current?.book || '');
  const [chapter, setChapter] = useState(current?.chapter || 0);
  const [from, setFrom] = useState(current?.from ? String(current.from) : '');
  const [to, setTo] = useState(current?.to ? String(current.to) : '');
  // the Agpeya hour, the Coptic day, the Library chapter
  const [hour, setHour] = useState(current?.hour || '');
  const [cm, setCm] = useState(() => current?.m || todayCoptic().m);
  const [cd, setCd] = useState(() => current?.d || todayCoptic().d);
  const [libQ, setLibQ] = useState('');
  const [libBook, setLibBook] = useState(current?.bookId || '');
  const [libN, setLibN] = useState(current?.n || 0);

  const books = getBooks();
  const matches = useMemo(() => (bookQ.trim() ? findBooks(bookQ, books).slice(0, 12) : []), [bookQ, books]);
  const bk = bookById(book);
  const chapterData = useAsync(() => (book && chapter ? loadChapter(book, chapter) : Promise.resolve(null)), [book, chapter]);
  const verseCount = chapterData.data?.chapter === chapter ? chapterData.data.verses.length : 0;
  const hours = useAsync(() => (kind === 'agpeya' ? getJSON<AgpeyaHourInfo[]>(`agpeya/${readLang}.json`) : Promise.resolve(null)), [kind, readLang]);
  const catalog = useAsync(() => (kind === 'book' ? getJSON<LibraryCatalog>(`library/${readLang}/catalog.json`) : Promise.resolve(null)), [kind, readLang]);
  const libMatches = useMemo(() => {
    const all = Object.entries(catalog.data?.books || {});
    const q = libQ.trim().toLowerCase();
    return (q ? all.filter(([, b]) => b.t.toLowerCase().includes(q)) : all).slice(0, 15);
  }, [catalog.data, libQ]);
  const libBookData = useAsync(() => (libBook ? getJSON<LibraryBook>(`library/${readLang}/${enc(libBook)}/book.json`) : Promise.resolve(null)), [libBook, readLang]);
  const months = coptic().MONTHS[lang] as string[];

  const study = (): Omit<Study, 'setAt' | 'by'> | null => {
    if (kind === 'bible') {
      if (!book || !chapter) return null;
      const f = Math.max(1, Number(from) || 1);
      const tt = Math.min(verseCount || 999, Number(to) || verseCount || 999);
      const whole = (!from && !to) || (f === 1 && tt >= verseCount);
      const name = bk ? bk[readLang] : book;
      const title = whole ? `${name} ${chapter}` : `${name} ${chapter}:${f}-${Math.max(f, tt)}`;
      return { kind, book, chapter, ...(whole ? {} : { from: f, to: Math.max(f, tt) }), lang: readLang, title };
    }
    if (kind === 'agpeya') {
      const h = hours.data?.find((x) => x.id === hour);
      return h ? { kind, hour, lang: readLang, title: h.title } : null;
    }
    if (kind === 'saint') return cm && cd ? { kind, m: cm, d: cd, lang: readLang, title: `${cd} ${months[cm - 1]}` } : null;
    if (kind === 'book') {
      const b = libBookData.data;
      if (!b || !libN) return null;
      return { kind, bookId: libBook, n: libN, lang: readLang, title: `${b.t} · ${b.ch[libN - 1]?.t || libN}` };
    }
    return null;
  };
  const ready = Boolean(study());
  const save = async () => {
    const s = study();
    if (!s) return;
    setBusy(true);
    try {
      await setStudy(classId, { ...s, note });
      Alert.alert(t('crNow'), t('crStudySet'), [{ text: t('ok'), onPress: () => router.replace({ pathname: '/class-study', params: { id: classId } }) }]);
    } catch (e) {
      Alert.alert(t('crChooseStudy'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const kinds: { value: StudyKind; label: string }[] = [
    { value: 'bible', label: t('bible') }, { value: 'agpeya', label: t('agpeya') }, { value: 'saint', label: t('synaxarium') }, { value: 'book', label: t('library') },
  ];
  const grid = (n: number, value: number, onPick: (k: number) => void) => (
    <View style={[st.grid, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      {Array.from({ length: n }, (_, i) => i + 1).map((k) => (
        <Pressable key={k} onPress={() => onPick(k)} accessibilityRole="button" style={[st.cell, { backgroundColor: k === value ? c.tint : c.card, borderColor: c.border }]}>
          <Text style={{ color: k === value ? (c.dark ? '#18130e' : '#fff') : c.text, fontWeight: '700' }}>{k}</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: t('crChooseStudy') }} />
      <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[st.pad, wide]} keyboardShouldPersistTaps="handled">
        <Text style={[{ color: c.muted, lineHeight: 21 }, align]}>{t('crPickHint')}</Text>
        <SectionTitle>{t('crPickKind')}</SectionTitle>
        <Segmented value={kind} onChange={setKind} options={kinds} />

        {kind === 'bible' ? (
          <>
            <SectionTitle>{t('crBook')}</SectionTitle>
            <Field value={bookQ} onChangeText={setBookQ} placeholder={t('crSearchBook')} autoCorrect={false} />
            {matches.length ? (
              <ChipRow>
                {matches.map((b) => <Chip key={b.id} label={b[lang]} active={b.id === book} onPress={() => { setBook(b.id); setChapter(0); setFrom(''); setTo(''); setBookQ(''); }} />)}
              </ChipRow>
            ) : null}
            {bk ? (
              <>
                <View style={[st.picked, { backgroundColor: c.chip, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <Icon name="book" color={c.tint} size={18} />
                  <Text style={[{ color: c.text, fontWeight: '700', flex: 1 }, align]}>{`${bk[lang]}${chapter ? ` ${chapter}` : ''}`}</Text>
                </View>
                <SectionTitle>{t('crChapter')}</SectionTitle>
                {grid(bk.chapters, chapter, (k) => { setChapter(k); setFrom(''); setTo(''); })}
                {chapter ? (
                  <>
                    <SectionTitle>{`${t('crVerses')}${verseCount ? ` · ${verseCount}` : ''}`}</SectionTitle>
                    <View style={[st.range, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                      <Field value={from} onChangeText={setFrom} placeholder={t('crFrom')} keyboardType="number-pad" style={{ flex: 1 }} />
                      <Field value={to} onChangeText={setTo} placeholder={t('crTo')} keyboardType="number-pad" style={{ flex: 1 }} />
                    </View>
                    <Text style={[{ color: c.muted, fontSize: 13 }, align]}>{!from && !to ? t('crWholeChapter') : ''}</Text>
                  </>
                ) : null}
              </>
            ) : (
              <Text style={[{ color: c.muted, fontSize: 13 }, align]}>{t('crChooseBookFirst')}</Text>
            )}
          </>
        ) : null}

        {kind === 'agpeya' ? (
          <>
            <SectionTitle>{t('crHour')}</SectionTitle>
            {hours.loading && !hours.data ? <ActivityIndicator color={c.tint} /> : (hours.data || []).map((h) => (
              <Pressable key={h.id} onPress={() => setHour(h.id)} accessibilityRole="button" style={[st.rowItem, { backgroundColor: h.id === hour ? c.chip : c.card, borderColor: h.id === hour ? c.tint : c.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <Icon name="agpeya" color={c.tint} size={18} />
                <Text style={[{ color: c.text, flex: 1, fontSize: 16 }, align]}>{h.title}</Text>
                {h.id === hour ? <Icon name="check" color={c.tint} size={18} /> : null}
              </Pressable>
            ))}
          </>
        ) : null}

        {kind === 'saint' ? (
          <>
            <SectionTitle>{t('crMonth')}</SectionTitle>
            <ChipRow>
              {months.map((m, i) => <Chip key={m} label={m} active={i + 1 === cm} onPress={() => { setCm(i + 1); setCd(Math.min(cd || 1, i === 12 ? 6 : 30)); }} />)}
            </ChipRow>
            <SectionTitle>{t('crDay')}</SectionTitle>
            {grid(cm === 13 ? 6 : 30, cd, setCd)}
          </>
        ) : null}

        {kind === 'book' ? (
          <>
            <SectionTitle>{t('crLibraryBook')}</SectionTitle>
            <Field value={libQ} onChangeText={setLibQ} placeholder={t('filterPh')} />
            {catalog.loading && !catalog.data ? <ActivityIndicator color={c.tint} /> : null}
            {!libBook || libQ ? libMatches.map(([bid, b]) => (
              <Pressable key={bid} onPress={() => { setLibBook(bid); setLibN(0); setLibQ(''); }} accessibilityRole="button" style={[st.rowItem, { backgroundColor: bid === libBook ? c.chip : c.card, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <Icon name="library" color={c.tint} size={18} />
                <Text style={[{ color: c.text, flex: 1, fontSize: 15 }, align]} numberOfLines={2}>{b.t}</Text>
              </Pressable>
            )) : null}
            {libBookData.data ? (
              <>
                <View style={[st.picked, { backgroundColor: c.chip, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <Icon name="library" color={c.tint} size={18} />
                  <Text style={[{ color: c.text, fontWeight: '700', flex: 1 }, align]}>{libBookData.data.t}</Text>
                </View>
                <SectionTitle>{t('crLibraryChapter')}</SectionTitle>
                {libBookData.data.ch.slice(0, 200).map((ch, i) => (
                  <Pressable key={i} onPress={() => setLibN(i + 1)} accessibilityRole="button" style={[st.rowItem, { backgroundColor: i + 1 === libN ? c.chip : c.card, borderColor: i + 1 === libN ? c.tint : c.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                    <Text style={{ color: c.verseNum, fontWeight: '800', minWidth: 24, textAlign: 'center' }}>{i + 1}</Text>
                    <Text style={[{ color: c.text, flex: 1, fontSize: 15 }, align]} numberOfLines={2}>{ch.t}</Text>
                  </Pressable>
                ))}
              </>
            ) : null}
          </>
        ) : null}

        <SectionTitle>{t('crNote')}</SectionTitle>
        <Field value={note} onChangeText={setNote} placeholder={t('crNotePh')} multiline maxLength={1000} style={{ minHeight: 80, textAlignVertical: 'top' }} />
        <View style={{ marginTop: 10 }}>
          {busy ? <ActivityIndicator color={c.tint} /> : <Button title={t('crSetStudy')} icon="check" onPress={() => void save()} disabled={!ready} />}
        </View>
      </ScrollView>
    </>
  );
}

const st = StyleSheet.create({
  pad: { padding: 16, gap: 8, paddingBottom: 60 },
  picked: { borderRadius: 12, padding: 12, gap: 10, alignItems: 'center' },
  grid: { flexWrap: 'wrap', gap: 6 },
  cell: { width: 44, height: 40, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  range: { gap: 8 },
  rowItem: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 10, alignItems: 'center', marginBottom: 6 },
});
