// A class's challenges (live quizzes) and exams (?id=class): the teacher makes new ones and runs them; students join
// the one that is live, sit an open exam, and look back at results.
import { Text } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { useClassAccess, useRtl } from '@/components/church/classroom';
import { ago } from '@/components/church/bits';
import { Icon } from '@/components/Icon';
import { Button, Empty, ErrorView, Loading, SectionTitle, wide } from '@/components/ui';
import { challenges, deleteChallenge, type Challenge } from '@/lib/classroom';
import type { Doc } from '@/lib/cloud';
import { useAsync, useLang, useReloadOnReturn, useT, useTheme } from '@/lib/hooks';

export default function ClassChallengesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const classId = String(id);
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const { rtl, align, row } = useRtl();
  const access = useClassAccess(classId);
  const canRead = access.data?.canRead ?? false;
  const list = useAsync(() => (canRead ? challenges(classId) : Promise.resolve([] as Doc<Challenge>[])), [classId, canRead]);
  useReloadOnReturn(list.reload);

  if (access.error && !access.data) return <ErrorView error={access.error} onRetry={access.reload} />;
  if (!access.data) return <Loading />;
  const { lead } = access.data;
  const open = (d: Doc<Challenge>) => router.push({ pathname: d.data.mode === 'exam' ? '/class-exam' : '/class-challenge', params: { id: classId, ch: d.id } });
  const edit = (d: Doc<Challenge>) => router.push({ pathname: '/class-quiz-edit', params: { id: classId, ch: d.id } });
  const del = (d: Doc<Challenge>) => Alert.alert(d.data.title, t('crDeleteChallengeQ'), [
    { text: t('cancel'), style: 'cancel' },
    { text: t('delete'), style: 'destructive', onPress: () => void deleteChallenge(classId, d.id).then(list.reload, (e) => Alert.alert(d.data.title, String(e?.message || e))) },
  ]);
  const items = list.data || [];
  const live = items.filter((d) => d.data.status === 'live');
  const rest = items.filter((d) => d.data.status !== 'live');
  const status = (d: Challenge) => (d.status === 'live' ? t('crLive') : d.status === 'ended' ? t('crEnded') : t('crDraft'));

  const Card = ({ d }: { d: Doc<Challenge> }) => {
    const x = d.data;
    const exam = x.mode === 'exam';
    const isLive = x.status === 'live';
    const facts = [t('crQuestions', { n: x.questions.length }), exam ? t('crMinutesQ', { n: x.minutes || 15 }) : t('crSecondsQ', { n: x.seconds || 20 }), x.createdAt ? ago(x.createdAt, lang) : null, x.status === 'ended' && x.participants != null ? t('crParticipants', { n: x.participants }) : null];
    return (
      <Pressable onPress={() => open(d)} onLongPress={lead ? () => del(d) : undefined} accessibilityRole="button" style={({ pressed }) => [st.card, { backgroundColor: isLive ? c.tint : c.card, borderColor: c.border, opacity: pressed ? 0.85 : 1 }]}>
        <View style={[st.cardHead, row]}>
          <Icon name={exam ? 'exam' : 'bolt'} color={isLive ? (c.dark ? '#18130e' : '#fff') : c.tint} size={22} />
          <Text style={[st.cardTitle, { color: isLive ? (c.dark ? '#18130e' : '#fff') : c.text }, align]} numberOfLines={2}>{x.title}</Text>
          <View style={[st.pill, { backgroundColor: isLive ? 'rgba(255,255,255,0.25)' : c.chip }]}>
            <Text style={{ color: isLive ? (c.dark ? '#18130e' : '#fff') : c.tint, fontSize: 12, fontWeight: '800' }}>{status(x)}</Text>
          </View>
        </View>
        <Text style={[{ color: isLive ? (c.dark ? '#3a2410' : 'rgba(255,255,255,0.9)') : c.muted, fontSize: 13 }, align]}>{facts.filter(Boolean).join(' · ')}</Text>
        {x.status === 'ended' && x.winners?.length ? <Text style={[{ color: c.muted, fontSize: 13 }, align]}>{t('crWinnersLine', { names: x.winners.map((w) => w.name || '—').join(rtl ? '، ' : ', ') })}</Text> : null}
        {lead && x.status === 'draft' ? (
          <View style={[st.actions, row]}>
            <Button title={t('crStart')} icon="play" small onPress={() => open(d)} />
            <Button title={t('chEdit')} icon="edit" kind="soft" small onPress={() => edit(d)} />
            <Button title={t('delete')} icon="trash" kind="ghost" small onPress={() => del(d)} />
          </View>
        ) : null}
      </Pressable>
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: t('crChallenges') }} />
      <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[st.pad, wide]} refreshControl={<RefreshControl refreshing={list.loading} onRefresh={list.reload} tintColor={c.tint} />}>
        {lead ? (
          <View style={[st.actions, row]}>
            <Button title={t('crNewChallenge')} icon="bolt" onPress={() => router.push({ pathname: '/class-quiz-edit', params: { id: classId, mode: 'live' } })} />
            <Button title={t('crNewExam')} icon="exam" kind="soft" onPress={() => router.push({ pathname: '/class-quiz-edit', params: { id: classId, mode: 'exam' } })} />
          </View>
        ) : null}
        {!canRead ? <Empty text={t('clLocked')} /> : list.loading && !list.data ? <Loading /> : !items.length ? <Empty text={lead ? t('crNoChallenges') : t('crWaitTeacher')} /> : (
          <>
            {live.length ? <SectionTitle>{t('crLive')}</SectionTitle> : null}
            {live.map((d) => <Card key={d.id} d={d} />)}
            {rest.length ? <SectionTitle>{t('crChallenges')}</SectionTitle> : null}
            {rest.map((d) => <Card key={d.id} d={d} />)}
          </>
        )}
      </ScrollView>
    </>
  );
}

const st = StyleSheet.create({
  pad: { padding: 16, gap: 10, paddingBottom: 60 },
  actions: { gap: 8, flexWrap: 'wrap' },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 8 },
  cardHead: { alignItems: 'center', gap: 10 },
  cardTitle: { flex: 1, fontSize: 17, fontWeight: '700' },
  pill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
});
