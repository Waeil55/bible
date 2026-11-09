// One class or meeting: what it is and who leads it, and its lessons (a meeting's topics). A meeting is open to every
// member of the church with no join step; a Sunday school class is for its students, who join with the teacher's code.
// Its teacher and the pastor see the code to share, the students, the tools to edit, close and delete it.
import { Text } from '@/components/ScaledText';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { CodeCard, JoinWithCode } from '@/components/church/ClassCode';
import { StudyCard, Tool } from '@/components/church/classroom';
import { VideoThumb, ago } from '@/components/church/bits';
import { Icon, type IconName } from '@/components/Icon';
import { Button, Empty, ErrorView, Field, Loading, SectionTitle, wide } from '@/components/ui';
import {
  addLesson, admit, classKind, deleteClass, deleteLesson, enrollments, getClass, isOwner, lessons, myEnrollment, myMembership, unenroll,
  updateClass, youtubeId, type Enrollment, type Lesson,
} from '@/lib/church';
import { classroomSummary, type Study } from '@/lib/classroom';
import { myUid, type Doc } from '@/lib/cloud';
import { useAsync, useLang, useReloadOnReturn, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';

export default function ClassScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const classId = String(id);
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const session = useApp((s) => s.session);
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  const [lTitle, setLTitle] = useState('');
  const [lBody, setLBody] = useState('');
  const [lYt, setLYt] = useState('');

  const { data, error, loading, reload } = useAsync(async () => {
    const k = await getClass(classId);
    if (!k) throw new Error(t('clUnavailable'));
    const meeting = classKind(k.data) === 'meeting';
    const [m, e] = await Promise.all([myMembership(k.data.churchId), meeting ? Promise.resolve(null) : myEnrollment(classId)]);
    const role = m?.status === 'active' ? m.role : null;
    // The same tests as firestore.rules: the class's own teacher, or the church's pastor.
    const lead = role === 'pastor' || (role === 'teacher' && k.data.teacherId === myUid());
    const open = k.data.status === 'active';
    const canRead = lead || isOwner() || (open && Boolean(role) && (meeting || e?.status === 'active'));
    const [ls, pending, members, room] = await Promise.all([
      canRead ? lessons(classId) : Promise.resolve([] as Doc<Lesson>[]),
      lead && !meeting ? enrollments(classId, 'pending') : Promise.resolve([] as Doc<Enrollment>[]),
      lead && !meeting ? enrollments(classId, 'active') : Promise.resolve([] as Doc<Enrollment>[]),
      // the classroom (lib/classroom.ts): what is live, the hands up, the reader's progress, the latest feed lines
      classroomSummary(classId, canRead, lead),
    ]);
    return { k: k.data, meeting, m, e, role, lead, open, canRead, lessons: ls, pending, members, room };
  }, [classId, session?.userId]);
  useReloadOnReturn(reload);

  if (error && !data) return <ErrorView error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const { k, meeting, m, e, role, lead, open, canRead } = data;
  const L = meeting
    ? { list: t('clTopics'), none: t('clNoTopics'), locked: t('clTopicsLocked'), add: t('clNewTopic'), title: t('clTopicTitle'), body: t('clTopicBody'), post: t('clPostTopic') }
    : { list: t('clLessons'), none: t('clNoLessons'), locked: t('clLocked'), add: t('clNewLesson'), title: t('clLessonTitle'), body: t('clLessonBody'), post: t('clPostLesson') };

  const act = async (fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(true);
    try {
      await fn();
      if (after) after();
      else reload();
    } catch (err) {
      Alert.alert(k.title, err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  const confirm = (title: string, question: string, label: string, fn: () => Promise<unknown>, after?: () => void) =>
    Alert.alert(title, question, [
      { text: t('cancel'), style: 'cancel' },
      { text: label, style: 'destructive', onPress: () => void act(fn, after) },
    ]);
  const postLesson = () => {
    if (!lTitle.trim()) return;
    if (lYt.trim() && !youtubeId(lYt)) return Alert.alert(L.add, t('chNotOnYouTube'));
    void act(() => addLesson(classId, { title: lTitle, body: lBody, youtube: lYt }), () => {
      setLTitle('');
      setLBody('');
      setLYt('');
      setWriting(false);
      reload();
    });
  };

  // What the reader can do here, by who they are.
  let status: ReactNode;
  if (!session) status = <Button title={t('signIn')} onPress={() => router.push('/login')} small />;
  else if (lead) status = <Text style={[{ color: c.text }, align]}>{k.teacherId === myUid() ? (meeting ? t('clYouLead') : t('clYouTeach')) : meeting ? t('clMeetingTools') : t('clTeacherTools')}</Text>;
  else if (!role) {
    status = (
      <>
        <Text style={[{ color: c.text }, align]}>{m?.status === 'pending' ? t('chPending') : m?.status === 'banned' ? t('chBanned') : t('clJoinChurchFirst')}</Text>
        {!m ? <Button title={t('clGoToChurch')} kind="soft" small onPress={() => router.push({ pathname: '/church/[id]', params: { id: k.churchId } })} /> : null}
      </>
    );
  } else if (meeting) status = <Text style={[{ color: c.text }, align]}>{t('clForMembers')}</Text>;
  else if (e) {
    status = (
      <>
        <Text style={[{ color: c.text, fontWeight: '700' }, align]}>{e.status === 'active' ? t('clIn') : t('clPending')}</Text>
        <Button title={t('clLeave')} kind="ghost" small onPress={() => confirm(t('clLeave'), t('clLeaveQ'), t('clLeave'), () => unenroll(classId))} />
      </>
    );
  } else status = null; // not in the class yet: the code box below

  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[st.pad, wide]}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.tint} />}>
      <Stack.Screen options={{ title: meeting ? t('clMeeting') : t('clClass') }} />
      <Text style={[st.title, { color: c.text }, align]}>{k.title}</Text>
      <Pressable onPress={() => router.push({ pathname: '/church/[id]', params: { id: k.churchId } })} accessibilityRole="link">
        <Text style={[{ color: c.tint, fontWeight: '700' }, align]}>{k.churchName}</Text>
      </Pressable>
      <View style={st.facts}>
        <Fact icon={meeting ? 'people' : 'book'} text={meeting ? `${t('clKindMeeting')} · ${t('clKindMeetingHint')}` : t('clKindClass')} />
        {k.teacherName ? <Fact icon="person" text={`${meeting ? t('clLeader') : t('clTeacher')}: ${k.teacherName}`} /> : null}
        {k.schedule ? <Fact icon="timer" text={k.schedule} /> : null}
        {!meeting ? <Fact icon="people" text={t('clStudents', { n: k.memberCount || 0 })} /> : null}
      </View>
      {k.description ? <Text style={[{ color: c.text, fontSize: 16, lineHeight: 25 }, align]}>{k.description}</Text> : null}

      {!open ? (
        <View style={[st.status, { backgroundColor: c.chip }]}>
          <Text style={[{ color: c.text, fontWeight: '700' }, align]}>{meeting ? t('clMeetingClosed') : t('clClosed')}</Text>
          {status}
        </View>
      ) : status ? (
        <View style={[st.status, { backgroundColor: c.chip }]}>
          {status}
          {busy ? <ActivityIndicator color={c.tint} /> : null}
        </View>
      ) : (
        <JoinWithCode
          churchId={k.churchId}
          onJoined={(r) => {
            if (r.classId === classId) reload();
            else router.replace({ pathname: '/class/[id]', params: { id: r.classId } });
          }}
        />
      )}

      {/* the classroom: what the class studies now, anything live, and its tools */}
      {canRead ? (
        <>
          <StudyCard classId={classId} study={k.study as Study | null | undefined} lead={lead} canOpen={canRead} />
          {data.room.live.map((d) => (
            <Pressable
              key={d.id}
              onPress={() => router.push({ pathname: d.data.mode === 'exam' ? '/class-exam' : '/class-challenge', params: { id: classId, ch: d.id } })}
              accessibilityRole="button"
              style={({ pressed }) => [st.live, { backgroundColor: c.tint, flexDirection: rtl ? 'row-reverse' : 'row', opacity: pressed ? 0.85 : 1 }]}>
              <Icon name={d.data.mode === 'exam' ? 'exam' : 'bolt'} color={c.dark ? '#18130e' : '#fff'} size={24} />
              <View style={{ flex: 1 }}>
                <Text style={[{ color: c.dark ? '#18130e' : '#fff', fontWeight: '800', fontSize: 16 }, align]}>{d.data.mode === 'exam' ? t('crExamOpen') : t('crLiveNow')}</Text>
                <Text style={[{ color: c.dark ? '#3a2410' : 'rgba(255,255,255,0.9)', fontSize: 13 }, align]} numberOfLines={1}>{d.data.title}</Text>
              </View>
              <Text style={{ color: c.dark ? '#18130e' : '#fff', fontWeight: '800' }}>{d.data.mode === 'exam' ? t('crTakeExam') : t('crJoinLive')}</Text>
            </Pressable>
          ))}
          <SectionTitle>{t('crTools')}</SectionTitle>
          <View style={[st.grid, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Tool icon="bolt" title={t('crChallenges')} detail={data.room.recent?.length ? data.room.recent[0].data.title : lead ? t('crNewChallenge') : undefined} onPress={() => router.push({ pathname: '/class-challenges', params: { id: classId } })} />
            <Tool icon="cards" title={t('crCards')} onPress={() => router.push({ pathname: '/class-cards', params: { id: classId } })} />
            <Tool icon="hand" title={lead ? t('crHands') : t('crHand')} detail={data.room.hands.length ? t('crHandsUp', { n: data.room.hands.length }) : undefined} hot={lead && data.room.hands.length > 0} onPress={() => router.push({ pathname: '/class-hands', params: { id: classId } })} />
            <Tool icon="chat" title={t('crChat')} onPress={() => router.push({ pathname: '/class-hands', params: { id: classId, tab: 'chat' } })} />
            <Tool icon="feed" title={t('crFeed')} detail={data.room.feed[0]?.data.title || data.room.feed[0]?.data.text?.slice(0, 60)} onPress={() => router.push({ pathname: '/class-feed', params: { id: classId } })} />
            <Tool icon="trophy" title={t('crBoard')} detail={data.room.progress ? [t('crPoints', { n: data.room.progress.points || 0 }), data.room.progress.streak ? t('crStreak', { n: data.room.progress.streak }) : null].filter(Boolean).join(' · ') : undefined} onPress={() => router.push({ pathname: '/class-board', params: { id: classId } })} />
          </View>
        </>
      ) : null}

      {lead && !meeting ? <CodeCard classId={classId} k={k} /> : null}

      <SectionTitle>{L.list}</SectionTitle>
      {lead && open ? (
        writing ? (
          <View style={[st.box, { backgroundColor: c.card, borderColor: c.border }]}>
            <Field value={lTitle} onChangeText={setLTitle} placeholder={L.title} maxLength={200} />
            <Field value={lBody} onChangeText={setLBody} placeholder={L.body} multiline maxLength={10000} style={{ minHeight: 120, textAlignVertical: 'top' }} />
            <Field value={lYt} onChangeText={setLYt} placeholder={t('chYoutube')} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
            <View style={[st.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <Button title={L.post} icon="send" onPress={postLesson} disabled={busy || !lTitle.trim()} small />
              <Button title={t('cancel')} kind="ghost" onPress={() => setWriting(false)} small />
            </View>
          </View>
        ) : (
          <Button title={L.add} icon="edit" kind="soft" onPress={() => setWriting(true)} />
        )
      ) : null}
      {canRead ? (
        data.lessons.length ? (
          data.lessons.map((l) => (
            <View key={l.id} style={[st.box, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[st.lessonTitle, { color: c.text }, align]}>{l.data.title}</Text>
              <Text style={[{ color: c.muted, fontSize: 13 }, align]}>{[l.data.authorName, ago(l.data.createdAt, lang)].filter(Boolean).join(' · ')}</Text>
              {l.data.body ? <Text style={[{ color: c.text, fontSize: 16, lineHeight: 25 }, align]} selectable>{l.data.body}</Text> : null}
              {l.data.youtubeId ? <VideoThumb youtubeId={l.data.youtubeId} title={l.data.title} /> : null}
              {lead ? <Button title={t('delete')} icon="trash" kind="ghost" small onPress={() => confirm(l.data.title, t('chDeleteQ'), t('delete'), () => deleteLesson(classId, l.id))} /> : null}
            </View>
          ))
        ) : (
          <Empty text={L.none} />
        )
      ) : (
        <View style={[st.locked, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Icon name="lock" color={c.muted} size={18} />
          <Text style={[{ color: c.muted, flex: 1 }, align]}>{L.locked}</Text>
        </View>
      )}

      {lead && !meeting ? (
        <>
          {data.pending.length ? (
            <>
              <SectionTitle>{t('clRequests')}</SectionTitle>
              {data.pending.map((p) => (
                <Person key={p.id} name={p.data.displayName || '—'}>
                  <Button title={t('clAdmit')} small onPress={() => void act(() => admit(classId, p.id))} disabled={busy} />
                  <Button title={t('chDecline')} kind="ghost" small onPress={() => void act(() => unenroll(classId, p.id))} disabled={busy} />
                </Person>
              ))}
            </>
          ) : null}
          <SectionTitle>{`${t('clMembersList')} (${data.members.length})`}</SectionTitle>
          {data.members.length ? (
            data.members.map((p) => (
              <Person key={p.id} name={p.data.displayName || '—'}>
                <Button title={t('chRemove')} kind="ghost" small onPress={() => confirm(p.data.displayName || t('clClass'), t('chRemove'), t('chRemove'), () => unenroll(classId, p.id))} disabled={busy} />
              </Person>
            ))
          ) : (
            <Text style={[{ color: c.muted }, align]}>{t('clNoMembers')}</Text>
          )}
        </>
      ) : null}
      {lead ? (
        <>
          <SectionTitle>{meeting ? t('clMeetingTools') : t('clTeacherTools')}</SectionTitle>
          <View style={st.tools}>
            <Button title={meeting ? t('clEditMeeting') : t('clEditTitle')} icon="edit" kind="soft" onPress={() => router.push({ pathname: '/class-edit', params: { id: classId } })} />
            <Button
              title={open ? (meeting ? t('clCloseMeeting') : t('clClose')) : meeting ? t('clReopenMeeting') : t('clReopen')}
              icon={open ? 'lock' : 'check'}
              kind="soft"
              onPress={() => void act(() => updateClass(classId, { status: open ? 'archived' : 'active' }))}
              disabled={busy}
            />
            <Button
              title={meeting ? t('clDeleteMeeting') : t('clDelete')}
              icon="trash"
              kind="ghost"
              onPress={() => confirm(meeting ? t('clDeleteMeeting') : t('clDelete'), meeting ? t('clDeleteMeetingQ') : t('clDeleteQ'), t('delete'), () => deleteClass(classId), () => router.back())}
              disabled={busy}
            />
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

function Fact({ icon, text }: { icon: IconName; text: string }) {
  const c = useTheme();
  const rtl = useLang() === 'ar';
  return (
    <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: 6, alignItems: 'center' }}>
      <Icon name={icon} color={c.muted} size={16} />
      <Text style={{ color: c.muted, flex: 1, textAlign: rtl ? 'right' : 'left' }}>{text}</Text>
    </View>
  );
}

function Person({ name, children }: { name: string; children: ReactNode }) {
  const c = useTheme();
  const rtl = useLang() === 'ar';
  return (
    <View style={[st.person, { backgroundColor: c.card, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <Text style={{ color: c.text, flex: 1, fontWeight: '600', textAlign: rtl ? 'right' : 'left' }} numberOfLines={1}>{name}</Text>
      {children}
    </View>
  );
}

const st = StyleSheet.create({
  pad: { padding: 16, gap: 10, paddingBottom: 48 },
  title: { fontSize: 24, fontWeight: '800' },
  facts: { gap: 4, marginVertical: 4 },
  status: { borderRadius: 12, padding: 12, gap: 8 },
  box: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 8, marginBottom: 6 },
  row: { gap: 8, flexWrap: 'wrap' },
  lessonTitle: { fontSize: 17, fontWeight: '700' },
  locked: { gap: 8, alignItems: 'center', padding: 8 },
  person: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 10, gap: 8, alignItems: 'center', marginBottom: 6 },
  tools: { gap: 8 },
  live: { borderRadius: 16, padding: 14, gap: 12, alignItems: 'center', marginTop: 4 },
  grid: { flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' },
});
