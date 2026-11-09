// Writing a challenge or an exam (?id=class, &mode=live|exam to make one, &ch=… to edit, &from=study to start from the
// class's passage): its title and time, and its questions, from the class's study or any Bible passage (the app
// writes them from the verses, no AI needed), from the helper's AI when it is there, or typed by the teacher.
import { Text } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { studyTitle, useClassAccess, useRtl } from '@/components/church/classroom';
import { Icon } from '@/components/Icon';
import { Button, Chip, ChipRow, ErrorView, Field, Loading, SectionTitle, Segmented, wide } from '@/components/ui';
import { bookById, chapterQuiz, getBooks, loadChapter, toolsAvailable } from '@/engine';
import { findBooks } from '@/lib/chapters';
import { challengeKey, createChallenge, getChallenge, updateChallenge, type ChallengeMode, type Question, type Study } from '@/lib/classroom';
import { aiAllowed } from '@/lib/consent';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { makeQuestions } from '@/lib/questionBank';
import { useApp } from '@/lib/store';

interface Draft extends Question { answer: number }
type Source = 'study' | 'passage' | 'own' | 'ai';

interface Existing { mode: ChallengeMode; title: string; seconds: number; minutes: number; qs: Draft[] }

export default function QuizEditScreen() {
  const p = useLocalSearchParams<{ id: string; mode?: string; ch?: string; from?: string }>();
  const classId = String(p.id);
  const t = useT();
  const access = useClassAccess(classId);
  // the challenge being edited, with its key
  const existing = useAsync<Existing | null>(async () => {
    if (!p.ch) return null;
    const [d, key] = await Promise.all([getChallenge(classId, String(p.ch)), challengeKey(classId, String(p.ch))]);
    if (!d) throw new Error(t('clUnavailable'));
    return { mode: d.data.mode, title: d.data.title, seconds: d.data.seconds || 20, minutes: d.data.minutes || 15, qs: d.data.questions.map((q, i) => ({ ...q, answer: key?.[i] ?? 0 })) };
  }, [classId, p.ch]);
  if (access.error && !access.data) return <ErrorView error={access.error} onRetry={access.reload} />;
  if (existing.error && !existing.data) return <ErrorView error={existing.error} onRetry={existing.reload} />;
  if (!access.data || (p.ch && existing.loading)) return <Loading />;
  return <Editor classId={classId} chId={p.ch ? String(p.ch) : null} existing={existing.data} study={(access.data.k.study as Study | null | undefined) || null} startMode={p.mode === 'exam' ? 'exam' : 'live'} fromStudy={p.from === 'study'} />;
}

function Editor({ classId, chId, existing, study, startMode, fromStudy }: { classId: string; chId: string | null; existing: Existing | null; study: Study | null; startMode: ChallengeMode; fromStudy: boolean }) {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const { align, row } = useRtl();
  const readLang = useApp((s) => s.prefs.readLang);
  const passage = study?.kind === 'bible' && study.book && study.chapter ? study : null;
  const [mode, setMode] = useState<ChallengeMode>(existing?.mode || startMode);
  const [title, setTitle] = useState(existing?.title || (passage ? studyTitle(passage, lang) : ''));
  const [seconds, setSeconds] = useState(existing?.seconds || 20);
  const [minutes, setMinutes] = useState(existing?.minutes || 15);
  const [qs, setQs] = useState<Draft[]>(existing?.qs || []);
  const [source, setSource] = useState<Source>(fromStudy ? 'study' : 'own');
  const [busy, setBusy] = useState(false);
  const [making, setMaking] = useState(false);
  const [seed, setSeed] = useState(0);
  const [ai, setAi] = useState(false);
  // the passage the questions come from: the class's study, or one chosen here
  const [bookQ, setBookQ] = useState('');
  const [book, setBook] = useState(passage?.book || '');
  const [chapter, setChapter] = useState(passage?.chapter || 0);
  // a question being written
  const [own, setOwn] = useState<Draft>({ q: '', options: ['', '', '', ''], answer: 0 });

  useEffect(() => {
    void toolsAvailable().then(setAi, () => setAi(false));
  }, []);

  const books = getBooks();
  const matches = useMemo(() => (bookQ.trim() ? findBooks(bookQ, books).slice(0, 12) : []), [bookQ, books]);
  const bk = bookById(book);
  const passageReady = Boolean(book && chapter);

  /** Questions from the passage's own words (lib/questionBank.ts): no internet, no AI. */
  const fromPassage = async (useStudyRange: boolean) => {
    if (!passageReady || !bk) return Alert.alert(t('crSource'), t('crNeedPassage'));
    setMaking(true);
    try {
      const [ch, other] = await Promise.all([loadChapter(book, chapter), loadChapter(book, chapter === 1 ? Math.min(2, bk.chapters) : chapter - 1)]);
      if (!ch) throw new Error(t('crNoText'));
      const from = useStudyRange && study?.book === book && study.chapter === chapter ? study.from || 1 : 1;
      const to = useStudyRange && study?.book === book && study.chapter === chapter ? study.to || ch.verses.length : ch.verses.length;
      const verses = ch.verses.filter((v) => v.n >= from && v.n <= to).map((v) => ({ n: v.n, text: readLang === 'ar' ? v.ar : v.en }));
      const ref = readLang === 'ar' ? `${bk.ar} ${chapter}` : `${bk.en} ${chapter}`;
      const made = makeQuestions({ lang: readLang, ref, verses, others: other && other.chapter !== chapter ? other.verses.map((v) => ({ n: v.n, text: readLang === 'ar' ? v.ar : v.en })) : [], chapterVerses: ch.verses.length, seed, count: 8 });
      setSeed((s) => s + 1);
      if (!made.length) throw new Error(t('crNoText'));
      setQs((prev) => [...prev, ...made.map((m) => ({ q: m.q, options: m.options, answer: m.answer, verse: m.verse, why: m.why }))]);
      if (!title) setTitle(ref);
    } catch (e) {
      Alert.alert(t('crSource'), e instanceof Error ? e.message : String(e));
    } finally {
      setMaking(false);
    }
  };
  /** Five questions written by the helper's AI from the chapter (engine chapterQuiz), when the reader allows it. */
  const fromAi = async () => {
    if (!passageReady) return Alert.alert(t('crSource'), t('crNeedPassage'));
    setMaking(true);
    try {
      const ok = await aiAllowed({ title: t('aiTitle'), body: t('aiBody'), allow: t('aiAllow'), deny: t('aiDeny') });
      if (!ok) throw new Error(t('needsAi'));
      const made = await chapterQuiz(book, chapter, readLang, seed);
      setSeed((s) => s + 1);
      setQs((prev) => [...prev, ...made.map((m) => ({ q: m.q, options: m.options, answer: m.answer, verse: m.verse, why: m.why }))]);
    } catch (e) {
      Alert.alert(t('crAiQuestions'), e instanceof Error ? e.message : String(e));
    } finally {
      setMaking(false);
    }
  };
  const addOwn = () => {
    const opts = own.options.map((o) => o.trim()).filter(Boolean);
    if (!own.q.trim() || opts.length < 2) return;
    const answer = Math.min(own.answer, opts.length - 1);
    setQs((prev) => [...prev, { q: own.q.trim(), options: opts, answer }]);
    setOwn({ q: '', options: ['', '', '', ''], answer: 0 });
  };
  const save = async () => {
    if (!title.trim() || !qs.length) return Alert.alert(t('crTitle'), qs.length ? t('crTitle') : t('crNoQuestions'));
    setBusy(true);
    try {
      const questions = qs.map(({ answer: _a, ...q }) => q);
      const answers = qs.map((q) => q.answer);
      const src = passageReady ? `${book}.${chapter}` : undefined;
      if (chId) await updateChallenge(classId, chId, { title, questions, answers, seconds, minutes });
      else await createChallenge(classId, { title, mode, questions, answers, seconds, minutes, source: src });
      router.back();
    } catch (e) {
      setBusy(false);
      Alert.alert(t('crChallenge'), e instanceof Error ? e.message : String(e));
    }
  };

  const heading = chId ? title || t('crChallenge') : mode === 'exam' ? t('crNewExam') : t('crNewChallenge');
  const sources: { value: Source; label: string }[] = [
    ...(study?.kind === 'bible' ? [{ value: 'study' as Source, label: t('crFromStudy') }] : []),
    { value: 'passage', label: t('crFromPassage') },
    { value: 'own', label: t('crWriteOwn') },
    ...(ai ? [{ value: 'ai' as Source, label: t('crAiQuestions') }] : []),
  ];

  return (
    <>
      <Stack.Screen options={{ title: heading }} />
      <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[st.pad, wide]} keyboardShouldPersistTaps="handled">
        {!chId ? (
          <>
            <Segmented value={mode} onChange={setMode} options={[{ value: 'live' as ChallengeMode, label: t('crModeLive') }, { value: 'exam' as ChallengeMode, label: t('crModeExam') }]} />
            <Text style={[{ color: c.muted, lineHeight: 20 }, align]}>{mode === 'exam' ? t('crModeExamHint') : t('crModeLiveHint')}</Text>
          </>
        ) : null}
        <SectionTitle>{t('crTitle')}</SectionTitle>
        <Field value={title} onChangeText={setTitle} placeholder={t('crTitlePh')} maxLength={200} />
        <SectionTitle>{mode === 'exam' ? t('crMinutes') : t('crSeconds')}</SectionTitle>
        {mode === 'exam'
          ? <Segmented value={minutes} onChange={setMinutes} options={[5, 10, 15, 30, 45].map((n) => ({ value: n, label: t('crMinutesQ', { n }) }))} />
          : <Segmented value={seconds} onChange={setSeconds} options={[10, 15, 20, 30, 60].map((n) => ({ value: n, label: `${n}` }))} />}

        <SectionTitle>{t('crSource')}</SectionTitle>
        <ChipRow>
          {sources.map((s) => <Chip key={s.value} label={s.label} active={source === s.value} onPress={() => setSource(s.value)} />)}
        </ChipRow>
        {source === 'study' && study ? (
          <View style={[st.box, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={[{ color: c.text, fontWeight: '700' }, align]}>{studyTitle(study, lang)}</Text>
            <Text style={[{ color: c.muted, fontSize: 13, lineHeight: 19 }, align]}>{t('crBankHint')}</Text>
            {making ? <ActivityIndicator color={c.tint} /> : <Button title={qs.length ? t('crMore') : t('crAddQuestion')} icon="sparkles" onPress={() => void fromPassage(true)} />}
          </View>
        ) : null}
        {source === 'passage' ? (
          <View style={[st.box, { backgroundColor: c.card, borderColor: c.border }]}>
            <Field value={bookQ} onChangeText={setBookQ} placeholder={t('crSearchBook')} autoCorrect={false} />
            {matches.length ? <ChipRow>{matches.map((b) => <Chip key={b.id} label={b[lang]} active={b.id === book} onPress={() => { setBook(b.id); setChapter(1); setBookQ(''); }} />)}</ChipRow> : null}
            {bk ? (
              <>
                <Text style={[{ color: c.text, fontWeight: '700' }, align]}>{`${bk[lang]} ${chapter}`}</Text>
                <View style={[st.grid, row]}>
                  {Array.from({ length: bk.chapters }, (_, i) => i + 1).map((k) => (
                    <Pressable key={k} onPress={() => setChapter(k)} style={[st.cell, { backgroundColor: k === chapter ? c.tint : c.chip }]}>
                      <Text style={{ color: k === chapter ? (c.dark ? '#18130e' : '#fff') : c.text, fontWeight: '700', fontSize: 13 }}>{k}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
            <Text style={[{ color: c.muted, fontSize: 13, lineHeight: 19 }, align]}>{t('crBankHint')}</Text>
            {making ? <ActivityIndicator color={c.tint} /> : <Button title={qs.length ? t('crMore') : t('crAddQuestion')} icon="sparkles" onPress={() => void fromPassage(false)} disabled={!passageReady} />}
          </View>
        ) : null}
        {source === 'ai' ? (
          <View style={[st.box, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={[{ color: c.text, fontWeight: '700' }, align]}>{bk ? `${bk[lang]} ${chapter}` : t('crNeedPassage')}</Text>
            {making ? <ActivityIndicator color={c.tint} /> : <Button title={t('crAiQuestions')} icon="sparkles" onPress={() => void fromAi()} disabled={!passageReady} />}
          </View>
        ) : null}
        {source === 'own' ? (
          <View style={[st.box, { backgroundColor: c.card, borderColor: c.border }]}>
            <Field value={own.q} onChangeText={(v) => setOwn({ ...own, q: v })} placeholder={t('crQuestion')} multiline maxLength={500} />
            {own.options.map((o, i) => (
              <View key={i} style={[st.optRow, row]}>
                <Pressable onPress={() => setOwn({ ...own, answer: i })} accessibilityRole="radio" accessibilityState={{ checked: own.answer === i }} hitSlop={8} style={[st.radio, { borderColor: own.answer === i ? '#2f7d4a' : c.border, backgroundColor: own.answer === i ? '#2f7d4a' : 'transparent' }]}>
                  {own.answer === i ? <Icon name="check" color="#fff" size={14} /> : null}
                </Pressable>
                <Field value={o} onChangeText={(v) => setOwn({ ...own, options: own.options.map((x, k) => (k === i ? v : x)) })} placeholder={t('crOption', { n: i + 1 })} maxLength={200} style={{ flex: 1 }} />
              </View>
            ))}
            <Text style={[{ color: c.muted, fontSize: 12.5 }, align]}>{`${t('crRight')}: ${t('crOption', { n: own.answer + 1 })}`}</Text>
            <Button title={t('crAddQuestion')} icon="plus" kind="soft" onPress={addOwn} disabled={!own.q.trim() || own.options.filter((o) => o.trim()).length < 2} />
          </View>
        ) : null}

        <SectionTitle>{`${t('crQuestions', { n: qs.length })}`}</SectionTitle>
        {qs.map((q, i) => (
          <View key={i} style={[st.qCard, { backgroundColor: c.card, borderColor: c.border }]}>
            <View style={[row, { alignItems: 'flex-start', gap: 8 }]}>
              <Text style={{ color: c.verseNum, fontWeight: '800', minWidth: 22 }}>{i + 1}</Text>
              <Text style={[{ color: c.text, flex: 1, fontSize: 15, lineHeight: 22 }, align]}>{q.q}</Text>
              <Pressable onPress={() => setQs(qs.filter((_, k) => k !== i))} hitSlop={8} accessibilityLabel={t('crRemove')}><Icon name="trash" color={c.muted} size={18} /></Pressable>
            </View>
            <View style={[st.opts, row]}>
              {q.options.map((o, k) => (
                <Pressable key={k} onPress={() => setQs(qs.map((x, j) => (j === i ? { ...x, answer: k } : x)))} style={[st.opt, { backgroundColor: k === q.answer ? 'rgba(47,125,74,0.14)' : c.chip, borderColor: k === q.answer ? '#2f7d4a' : 'transparent' }]}>
                  <Text style={{ color: c.text, fontSize: 13 }} numberOfLines={2}>{o}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
        {!qs.length ? <Text style={[{ color: c.muted }, align]}>{t('crNoQuestions')}</Text> : null}
        <View style={{ marginTop: 12 }}>
          {busy ? <ActivityIndicator color={c.tint} /> : <Button title={mode === 'exam' ? t('crSaveExam') : t('crSaveChallenge')} icon="check" onPress={() => void save()} disabled={!title.trim() || !qs.length} />}
        </View>
      </ScrollView>
    </>
  );
}

const st = StyleSheet.create({
  pad: { padding: 16, gap: 8, paddingBottom: 60 },
  box: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 10 },
  grid: { flexWrap: 'wrap', gap: 5 },
  cell: { width: 36, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  optRow: { alignItems: 'center', gap: 8 },
  radio: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  qCard: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 8 },
  opts: { flexWrap: 'wrap', gap: 6 },
  opt: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, borderWidth: 1, maxWidth: '48%' },
});
