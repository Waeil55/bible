// A live challenge (?id=class&ch=challenge): the teacher runs it from their phone (start, show each question, show its
// answer, next, end with a prize and a word), the students answer on theirs as the seconds run, and the leaderboard
// and the podium show at the end. The phones ask the server for the state every second and a half while it runs.
import { Text } from '@/components/ScaledText';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';

import { Countdown, Podium, QuestionView, useClassAccess, useRtl } from '@/components/church/classroom';
import { Icon } from '@/components/Icon';
import { Button, Empty, ErrorView, Field, Loading, SectionTitle, wide } from '@/components/ui';
import {
  answerChallenge, answerSheets, challengeKey, endChallenge, getChallenge, myAnswers, openQuestion, revealAnswers, shownQuestion, startChallenge,
  type AnswerSheet, type Challenge,
} from '@/lib/classroom';
import { CloudError, myUid, type Doc } from '@/lib/cloud';
import { useT, useTheme } from '@/lib/hooks';

const POLL_MS = 1500;

/** The challenge, and with it the leaderboard (the teacher while it runs, everyone once a question is closed or it has ended) and the reader's own sheet. */
async function fetchState(classId: string, chId: string, lead: boolean) {
  const d = await getChallenge(classId, chId);
  if (!d) return { ch: null, sheets: null, mine: null };
  const shown = shownQuestion(d.data);
  const wantBoard = lead || d.data.status === 'ended' || (shown && !shown.open);
  const [sheets, mine] = await Promise.all([
    wantBoard ? answerSheets(classId, chId).catch(() => [] as Doc<AnswerSheet>[]) : Promise.resolve(null),
    lead ? Promise.resolve(null) : myAnswers(classId, chId).catch(() => null),
  ]);
  return { ch: d.data, sheets, mine };
}

export default function ChallengeScreen() {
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
  const [prize, setPrize] = useState('');
  const [message, setMessage] = useState('');
  // the student's answer to the question shown, and what the server said of it
  const [picked, setPicked] = useState<{ q: number; choice: number; right?: boolean; points?: number; late?: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(
    () =>
      fetchState(classId, chId, lead).then(
        (r) => {
          if (!r.ch) return setError(new Error(t('clUnavailable')));
          setCh(r.ch);
          setError(null);
          if (r.sheets) setSheets(r.sheets);
          if (!lead) setMine(r.mine);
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
  // while it runs, the state is asked for again and again
  useEffect(() => {
    if (!canRead || !ch || ch.status === 'ended') return;
    timer.current = setInterval(() => void load(), POLL_MS);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [canRead, ch?.status, ch, load]);
  // (an answer given to an earlier question is simply not the shown one's: picked.q is checked where it is used)
  const shown = ch ? shownQuestion(ch) : null;

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await load();
    } catch (e) {
      Alert.alert(ch?.title || t('crChallenge'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const choose = async (k: number) => {
    if (!shown || !shown.open || picked) return;
    setPicked({ q: shown.i, choice: k });
    try {
      const r = await answerChallenge(classId, chId, shown.i, k);
      setPicked({ q: shown.i, choice: k, right: r.right, points: r.points });
      void Haptics.notificationAsync(r.right ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => undefined);
    } catch (e) {
      const late = e instanceof CloudError && e.code === 'FAILED_PRECONDITION';
      setPicked({ q: shown.i, choice: k, late });
      if (!late) Alert.alert(ch?.title || t('crChallenge'), e instanceof Error ? e.message : String(e));
    }
  };

  if (access.error && !access.data) return <ErrorView error={access.error} onRetry={access.reload} />;
  if (!access.data) return <Loading />;
  if (!canRead) return <Empty text={t('clLocked')} />;
  if (error && !ch) return <ErrorView error={error} onRetry={load} />;
  if (!ch) return <Loading />;
  const n = ch.questions.length;
  const me = myUid();
  const myScore = mine?.score || 0;
  const answered = shown ? sheets.filter((s) => s.data.answers && s.data.answers[shown.i]).length : 0;
  const rank = sheets.findIndex((s) => s.id === me) + 1;
  const title = ch.title;

  const board = (top?: number) => (
    <View style={st.board}>
      <SectionTitle>{t('crLeaderboard')}</SectionTitle>
      {!sheets.length ? <Text style={[{ color: c.muted }, align]}>{t('crNoAnswersYet')}</Text> : sheets.slice(0, top || 100).map((s, i) => (
        <View key={s.id} style={[st.boardRow, row, { backgroundColor: s.id === me ? c.chip : c.card, borderColor: c.border }]}>
          <Text style={[st.rank, { color: i < 3 ? c.gold : c.muted }]}>{i + 1}</Text>
          <Text style={[{ color: c.text, flex: 1, fontWeight: s.id === me ? '800' : '600' }, align]} numberOfLines={1}>{s.id === me ? t('crYou') : s.data.name || '—'}</Text>
          <Text style={{ color: c.tint, fontWeight: '800' }}>{s.data.score || 0}</Text>
        </View>
      ))}
    </View>
  );

  let body;
  if (ch.status === 'ended') {
    body = (
      <>
        <Text style={[st.state, { color: c.muted }]}>{t('crFinished')}</Text>
        <Podium winners={ch.winners || []} prize={ch.prize} message={ch.message} />
        {!lead && rank > 0 && rank <= 3 ? <Text style={[st.won, { color: c.gold }]}>{t('crYouWon', { n: t(rank === 1 ? 'crPlace1' : rank === 2 ? 'crPlace2' : 'crPlace3') })}</Text> : null}
        {!lead && mine ? <Text style={[st.score, { color: c.text }]}>{t('crYourScore', { n: myScore })}</Text> : null}
        {board()}
        <Button title={t('crPlayAgain')} icon="bolt" kind="soft" onPress={() => router.back()} />
      </>
    );
  } else if (ch.status === 'draft') {
    body = lead ? (
      <>
        <Text style={[{ color: c.muted, lineHeight: 21 }, align]}>{`${t('crQuestions', { n })} · ${t('crSecondsQ', { n: ch.seconds || 20 })}`}</Text>
        <Button title={t('crStart')} icon="play" onPress={() => void act(() => startChallenge(classId, chId, 'live'))} disabled={busy || !n} />
        <Button title={t('chEdit')} icon="edit" kind="soft" onPress={() => router.push({ pathname: '/class-quiz-edit', params: { id: classId, ch: chId } })} />
      </>
    ) : (
      <Empty text={t('crWaitTeacher')} />
    );
  } else if (!shown) {
    // the lobby
    body = lead ? (
      <>
        <View style={[st.lobby, { backgroundColor: c.card, borderColor: c.border }]}>
          <ActivityIndicator color={c.tint} />
          <Text style={[{ color: c.text, fontSize: 17, fontWeight: '700' }]}>{t('crLobby')}</Text>
          <Text style={{ color: c.muted }}>{`${t('crQuestions', { n })} · ${t('crSecondsQ', { n: ch.seconds || 20 })}`}</Text>
        </View>
        <Button title={t('crShowQuestion')} icon="play" onPress={() => void act(() => openQuestion(classId, chId, 0))} disabled={busy} />
      </>
    ) : (
      <View style={[st.lobby, { backgroundColor: c.card, borderColor: c.border }]}>
        <Icon name="bolt" color={c.gold} size={40} />
        <Text style={[{ color: c.text, fontSize: 22, fontWeight: '800' }]}>{t('crGetReady')}</Text>
        <Text style={{ color: c.muted }}>{t('crWaitTeacher')}</Text>
      </View>
    );
  } else {
    const q = ch.questions[shown.i];
    const right = shown.open ? null : (ch.reveal?.[shown.i] ?? null);
    const last = shown.i >= n - 1;
    if (lead) {
      body = (
        <>
          {shown.open && ch.questionAt ? <Countdown openedAt={ch.questionAt} seconds={ch.seconds || 20} /> : null}
          <QuestionView q={q} i={shown.i} n={n} chosen={null} right={right} big />
          <Text style={[{ color: c.muted, textAlign: 'center' }]}>{t('crAnswersIn', { n: answered, m: Math.max(answered, access.data.k.memberCount || 0) })}</Text>
          {shown.open ? (
            <Button title={t('crShowAnswer')} icon="eye" onPress={() => void act(() => revealAnswers(classId, chId, (key || []).slice(0, shown.i + 1)))} disabled={busy || !key} />
          ) : last ? (
            <View style={[st.endBox, { backgroundColor: c.card, borderColor: c.gold }]}>
              <Text style={[{ color: c.text, fontWeight: '700' }, align]}>{t('crEnd')}</Text>
              <Field value={prize} onChangeText={setPrize} placeholder={t('crPrizePh')} maxLength={300} />
              <Field value={message} onChangeText={setMessage} placeholder={t('crMessagePh')} maxLength={1000} multiline />
              <Button title={t('crAnnounce')} icon="trophy" onPress={() => void act(() => endChallenge(classId, chId, prize, message))} disabled={busy} />
            </View>
          ) : (
            <Button title={t('crNextQuestion')} icon="right" onPress={() => void act(() => openQuestion(classId, chId, shown.i + 1))} disabled={busy} />
          )}
          {!shown.open ? board(5) : null}
        </>
      );
    } else {
      const myChoice = picked && picked.q === shown.i ? picked.choice : mine?.answers?.[shown.i]?.choice ?? null;
      const result = picked && picked.q === shown.i ? picked : null;
      body = (
        <>
          {shown.open && ch.questionAt ? <Countdown openedAt={ch.questionAt} seconds={ch.seconds || 20} /> : null}
          <QuestionView q={q} i={shown.i} n={n} chosen={myChoice} right={right} onChoose={shown.open ? choose : undefined} disabled={!shown.open} big />
          {result?.right === true ? <Text style={[st.verdict, { color: '#2f7d4a' }]}>{t('crCorrect', { n: result.points || 0 })}</Text> : null}
          {result?.right === false ? <Text style={[st.verdict, { color: '#c0392b' }]}>{t('crWrong')}</Text> : null}
          {result?.late ? <Text style={[st.verdict, { color: c.muted }]}>{t('crTooLate')}</Text> : null}
          {myChoice != null && shown.open && !result?.right && result?.right !== false && !result?.late ? <ActivityIndicator color={c.tint} /> : null}
          {myChoice != null && shown.open && result && (result.right != null || result.late) ? <Text style={[{ color: c.muted, textAlign: 'center' }]}>{t('crWaitNext')}</Text> : null}
          <Text style={[st.score, { color: c.text }]}>{t('crYourScore', { n: Math.max(myScore, (mine?.score || 0) + (result?.points || 0) - (mine?.answers?.[shown.i]?.points || 0)) })}</Text>
          {!shown.open ? board(5) : null}
        </>
      );
    }
  }

  return (
    <>
      <Stack.Screen options={{ title }} />
      <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[st.pad, wide]} keyboardShouldPersistTaps="handled">
        {body}
      </ScrollView>
    </>
  );
}

const st = StyleSheet.create({
  pad: { padding: 16, gap: 14, paddingBottom: 60 },
  state: { textAlign: 'center', fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, fontSize: 13 },
  lobby: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 28, alignItems: 'center', gap: 10 },
  verdict: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  score: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  won: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  board: { gap: 6 },
  boardRow: { alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  rank: { fontWeight: '800', minWidth: 22, textAlign: 'center' },
  endBox: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 8 },
});
