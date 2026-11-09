// An exam (?id=class&ch=exam): a student sits it alone, within its minutes, and hands it in once; the server grades
// it and the corrections show. The teacher opens and closes it and sees every student's result.
import { Text } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';

import { QuestionView, useClassAccess, useRtl } from '@/components/church/classroom';
import { Icon } from '@/components/Icon';
import { Button, Empty, ErrorView, Loading, SectionTitle, wide } from '@/components/ui';
import { answerSheets, challengeKey, endChallenge, getChallenge, myAnswers, startChallenge, submitExam, type AnswerSheet, type Challenge } from '@/lib/classroom';
import { type Doc } from '@/lib/cloud';
import { useT, useTheme } from '@/lib/hooks';

/** The exam with, for the teacher, every student's sheet, and for a student their own. */
async function fetchExam(classId: string, chId: string, lead: boolean) {
  const d = await getChallenge(classId, chId);
  if (!d) return { ch: null, sheets: null, mine: null };
  const [sheets, mine] = await Promise.all([
    lead ? answerSheets(classId, chId).catch(() => [] as Doc<AnswerSheet>[]) : Promise.resolve(null),
    lead ? Promise.resolve(null) : myAnswers(classId, chId).catch(() => null),
  ]);
  return { ch: d.data, sheets, mine };
}

export default function ExamScreen() {
  const p = useLocalSearchParams<{ id: string; ch: string }>();
  const classId = String(p.id);
  const chId = String(p.ch);
  const c = useTheme();
  const t = useT();
  const { align, row } = useRtl();
  const access = useClassAccess(classId);
  const lead = access.data?.lead ?? false;
  const canRead = access.data?.canRead ?? false;
  const [ch, setCh] = useState<Challenge | null>(null);
  const [key, setKey] = useState<number[] | null>(null);
  const [sheets, setSheets] = useState<Doc<AnswerSheet>[]>([]);
  const [mine, setMine] = useState<AnswerSheet | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  // the student's sitting
  const [startedAt, setStartedAt] = useState(0);
  const [given, setGiven] = useState<Record<number, number>>({});
  const [result, setResult] = useState<{ right: number; total: number; key: number[] | null } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(
    () =>
      fetchExam(classId, chId, lead).then(
        (r) => {
          if (!r.ch) return setError(new Error(t('clUnavailable')));
          setCh(r.ch);
          setError(null);
          if (lead) setSheets(r.sheets || []);
          else setMine(r.mine);
        },
        (e: unknown) => setError(e instanceof Error ? e : new Error(String(e))),
      ),
    [classId, chId, lead, t],
  );
  useEffect(() => {
    if (!canRead) return;
    void load();
    if (lead) void challengeKey(classId, chId).then(setKey, () => setKey(null));
  }, [canRead, lead, load, classId, chId]);
  // the teacher's results refresh while the exam is open; the student's clock ticks
  useEffect(() => {
    if (!canRead || !ch || ch.status !== 'live') return;
    const id = setInterval(() => {
      setNow(Date.now());
      if (lead) void load();
    }, lead ? 5000 : 1000);
    return () => clearInterval(id);
  }, [canRead, lead, ch, load]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await load();
    } catch (e) {
      Alert.alert(ch?.title || t('crExam'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const handIn = () => {
    if (!ch) return;
    const missing = ch.questions.length - Object.keys(given).length;
    Alert.alert(t('crSubmit'), [missing > 0 ? t('crUnanswered', { n: missing }) : '', t('crSubmitQ')].filter(Boolean).join('\n'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('crSubmit'), onPress: () => void act(async () => {
        const r = await submitExam(classId, chId, ch.questions.map((_, i) => given[i] ?? -1), startedAt);
        setResult({ right: r.right, total: r.total, key: r.key });
      }) },
    ]);
  };

  if (access.error && !access.data) return <ErrorView error={access.error} onRetry={access.reload} />;
  if (!access.data) return <Loading />;
  if (!canRead) return <Empty text={t('clLocked')} />;
  if (error && !ch) return <ErrorView error={error} onRetry={load} />;
  if (!ch) return <Loading />;
  const n = ch.questions.length;
  const minutes = ch.minutes || 15;
  const left = startedAt ? Math.max(0, minutes * 60 - (now - startedAt) / 1000) : 0;
  const mm = Math.floor(left / 60);
  const ss = Math.floor(left % 60);

  /** The corrections: each question with the student's answer and the right one. */
  const corrections = (sheet: AnswerSheet | null, answers: number[] | null) => (
    <>
      <SectionTitle>{t('crCorrections')}</SectionTitle>
      {ch.questions.map((q, i) => (
        <View key={i} style={[st.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <QuestionView q={q} i={i} n={n} chosen={sheet?.answers?.[i]?.choice ?? given[i] ?? null} right={answers ? answers[i] : null} disabled />
        </View>
      ))}
    </>
  );

  let body;
  if (lead) {
    body = (
      <>
        <Text style={[{ color: c.muted, lineHeight: 21 }, align]}>{t('crExamIntro', { n, m: minutes })}</Text>
        {ch.status === 'draft' ? (
          <View style={[row, { gap: 8, flexWrap: 'wrap' }]}>
            <Button title={t('crStart')} icon="play" onPress={() => void act(() => startChallenge(classId, chId, 'exam', minutes))} disabled={busy || !n} />
            <Button title={t('chEdit')} icon="edit" kind="soft" onPress={() => router.push({ pathname: '/class-quiz-edit', params: { id: classId, ch: chId } })} />
          </View>
        ) : ch.status === 'live' ? (
          <Button title={t('crEndExam')} icon="lock" kind="soft" onPress={() => void act(() => endChallenge(classId, chId))} disabled={busy} />
        ) : (
          <Text style={[{ color: c.muted, fontWeight: '700' }, align]}>{t('crExamClosed')}</Text>
        )}
        <SectionTitle>{`${t('crResults')} (${sheets.length})`}</SectionTitle>
        {!sheets.length ? <Text style={[{ color: c.muted }, align]}>{t('crNoResults')}</Text> : sheets.map((s, i) => {
          const pct = s.data.total ? s.data.right / s.data.total : 0;
          return (
            <View key={s.id} style={[st.resRow, row, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[st.rank, { color: i < 3 ? c.gold : c.muted }]}>{i + 1}</Text>
              <Text style={[{ color: c.text, flex: 1, fontWeight: '600' }, align]} numberOfLines={1}>{s.data.name || '—'}</Text>
              {s.data.durationMs ? <Text style={{ color: c.muted, fontSize: 12 }}>{`${Math.round(s.data.durationMs / 60000)} ${t('crMinutesQ', { n: '' }).trim()}`}</Text> : null}
              <View style={[st.pill, { backgroundColor: pct >= 0.6 ? 'rgba(47,125,74,0.16)' : 'rgba(192,57,43,0.12)' }]}>
                <Text style={{ color: pct >= 0.6 ? '#2f7d4a' : '#c0392b', fontWeight: '800' }}>{t('crRightOf', { r: s.data.right || 0, n: s.data.total || n })}</Text>
              </View>
            </View>
          );
        })}
        {ch.status !== 'draft' && key ? corrections(null, key) : null}
      </>
    );
  } else if (mine?.submittedAt || result) {
    const right = result?.right ?? mine?.right ?? 0;
    const total = result?.total ?? mine?.total ?? n;
    const answers = result?.key ?? (ch.status === 'ended' ? ch.reveal || null : null);
    const passed = total ? right / total >= 0.6 : false;
    body = (
      <>
        <View style={[st.resultBox, { backgroundColor: c.card, borderColor: passed ? '#2f7d4a' : c.border }]}>
          <Icon name={passed ? 'school' : 'book'} color={passed ? '#2f7d4a' : c.muted} size={36} />
          <Text style={[st.big, { color: c.text }]}>{t('crYourResult', { r: right, n: total })}</Text>
          <Text style={{ color: passed ? '#2f7d4a' : c.muted, fontWeight: '700', textAlign: 'center' }}>{passed ? t('crPassed') : t('crTryHarder')}</Text>
          <Text style={{ color: c.muted, fontSize: 13 }}>{t('crSubmitted')}</Text>
        </View>
        {answers || mine ? corrections(mine, answers) : null}
      </>
    );
  } else if (ch.status !== 'live') {
    body = <Empty text={ch.status === 'ended' ? t('crExamClosed') : t('crWaitTeacher')} />;
  } else if (!startedAt) {
    body = (
      <View style={[st.resultBox, { backgroundColor: c.card, borderColor: c.border }]}>
        <Icon name="exam" color={c.tint} size={36} />
        <Text style={[st.big, { color: c.text }]}>{ch.title}</Text>
        <Text style={{ color: c.muted, textAlign: 'center', lineHeight: 21 }}>{t('crExamIntro', { n, m: minutes })}</Text>
        <Button title={t('crBeginExam')} icon="play" onPress={() => setStartedAt(Date.now())} />
      </View>
    );
  } else {
    body = (
      <>
        <View style={[st.clock, { backgroundColor: left < 60 ? 'rgba(192,57,43,0.12)' : c.chip }]}>
          <Icon name="timer" color={left < 60 ? '#c0392b' : c.tint} size={18} />
          <Text style={{ color: left < 60 ? '#c0392b' : c.text, fontWeight: '800', fontSize: 16 }}>{`${mm}:${String(ss).padStart(2, '0')}`}</Text>
          {left <= 0 ? <Text style={{ color: '#c0392b', fontWeight: '700' }}>{t('crTimeUp')}</Text> : null}
        </View>
        {ch.questions.map((q, i) => (
          <View key={i} style={[st.card, { backgroundColor: c.card, borderColor: given[i] != null ? c.tint : c.border }]}>
            <QuestionView q={q} i={i} n={n} chosen={given[i] ?? null} right={null} onChoose={(k) => setGiven({ ...given, [i]: k })} disabled={false} />
            {given[i] != null ? <Button title={t('crChangeStudy')} kind="ghost" small onPress={() => { const g = { ...given }; delete g[i]; setGiven(g); }} /> : null}
          </View>
        ))}
        {busy ? <ActivityIndicator color={c.tint} /> : <Button title={t('crSubmit')} icon="check" onPress={handIn} />}
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: ch.title }} />
      <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[st.pad, wide]}>{body}</ScrollView>
    </>
  );
}

const st = StyleSheet.create({
  pad: { padding: 16, gap: 12, paddingBottom: 60 },
  card: { borderRadius: 16, borderWidth: 1.5, padding: 14, gap: 8 },
  resRow: { alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  rank: { fontWeight: '800', minWidth: 22, textAlign: 'center' },
  pill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  resultBox: { borderRadius: 18, borderWidth: 1.5, padding: 24, alignItems: 'center', gap: 10 },
  big: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  clock: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, padding: 10 },
});
