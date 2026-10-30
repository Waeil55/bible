// One class's page: what it is and who teaches it, joining or leaving it, its lessons for those admitted, and for its
// teacher and the pastor: new lessons, requests to answer, the members, editing, closing and deleting the class.
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { VideoThumb, ago } from '@/components/church/bits';
import { Icon } from '@/components/Icon';
import { Button, Empty, ErrorView, Field, Loading, SectionTitle, wide } from '@/components/ui';
import {
  addLesson, admit, deleteClass, deleteLesson, enroll, enrollments, getClass, isOwner, lessons, myEnrollment, myMembership, unenroll,
  updateClass, youtubeId, type Enrollment, type Lesson,
} from '@/lib/church';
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
    if (!k) throw new Error(t('chUnavailable'));
    const [m, e] = await Promise.all([myMembership(k.data.churchId), myEnrollment(classId)]);
    const role = m?.status === 'active' ? m.role : null;
    // The same tests as firestore.rules: the class's own teacher, or the church's pastor.
    const lead = role === 'pastor' || (role === 'teacher' && k.data.teacherId === myUid());
    const open = k.data.status === 'active';
    const canRead = lead || isOwner() || (open && Boolean(role) && e?.status === 'active');
    const [ls, pending, members] = await Promise.all([
      canRead ? lessons(classId) : Promise.resolve([] as Doc<Lesson>[]),
      lead ? enrollments(classId, 'pending') : Promise.resolve([] as Doc<Enrollment>[]),
      lead ? enrollments(classId, 'active') : Promise.resolve([] as Doc<Enrollment>[]),
    ]);
    return { k: k.data, m, e, role, lead, open, canRead, lessons: ls, pending, members };
  }, [classId, session?.userId]);
  useReloadOnReturn(reload);

  if (error && !data) return <ErrorView error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const { k, m, e, role, lead, open, canRead } = data;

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
    if (lYt.trim() && !youtubeId(lYt)) return Alert.alert(t('clNewLesson'), t('chNotOnYouTube'));
    void act(() => addLesson(classId, { title: lTitle, body: lBody, youtube: lYt }), () => {
      setLTitle('');
      setLBody('');
      setLYt('');
      setWriting(false);
      reload();
    });
  };

  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[st.pad, wide]}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.tint} />}>
      <Text style={[st.title, { color: c.text }, align]}>{k.title}</Text>
      <Pressable onPress={() => router.push({ pathname: '/church/[id]', params: { id: k.churchId } })} accessibilityRole="link">
        <Text style={[{ color: c.tint, fontWeight: '700' }, align]}>{k.churchName}</Text>
      </Pressable>
      <View style={st.facts}>
        {k.teacherName ? <Fact icon="person" text={`${t('clTeacher')}: ${k.teacherName}`} /> : null}
        {k.schedule ? <Fact icon="timer" text={k.schedule} /> : null}
        <Fact icon="people" text={`${t('clStudents', { n: k.memberCount || 0 })} · ${k.access === 'open' ? t('clAccessOpen') : t('clAccessApproval')}`} />
      </View>
      {k.description ? <Text style={[{ color: c.text, fontSize: 16, lineHeight: 25 }, align]}>{k.description}</Text> : null}

      <View style={[st.status, { backgroundColor: c.chip }]}>
        {!open ? <Text style={[{ color: c.text, fontWeight: '700' }, align]}>{t('clClosed')}</Text> : null}
        {!session ? (
          <Button title={t('signIn')} onPress={() => router.push('/login')} small />
        ) : lead ? (
          <Text style={[{ color: c.text }, align]}>{k.teacherId === myUid() ? t('clYouTeach') : t('clTeacherTools')}</Text>
        ) : !role ? (
          <>
            <Text style={[{ color: c.text }, align]}>{m?.status === 'pending' ? t('chPending') : t('clJoinChurchFirst')}</Text>
            {!m ? <Button title={t('clGoToChurch')} kind="soft" small onPress={() => router.push({ pathname: '/church/[id]', params: { id: k.churchId } })} /> : null}
          </>
        ) : !e ? (
          open ? <Button title={k.access === 'open' ? t('clJoin') : t('clAsk')} icon="plus" onPress={() => void act(() => enroll(classId, k))} disabled={busy} /> : null
        ) : (
          <>
            <Text style={[{ color: c.text, fontWeight: '700' }, align]}>{e.status === 'active' ? t('clIn') : t('clPending')}</Text>
            <Button title={t('clLeave')} kind="ghost" small onPress={() => confirm(t('clLeave'), t('clLeaveQ'), t('clLeave'), () => unenroll(classId))} />
          </>
        )}
        {busy ? <ActivityIndicator color={c.tint} /> : null}
      </View>

      <SectionTitle>{t('clLessons')}</SectionTitle>
      {lead && open ? (
        writing ? (
          <View style={[st.box, { backgroundColor: c.card, borderColor: c.border }]}>
            <Field value={lTitle} onChangeText={setLTitle} placeholder={t('clLessonTitle')} maxLength={200} />
            <Field value={lBody} onChangeText={setLBody} placeholder={t('clLessonBody')} multiline maxLength={10000} style={{ minHeight: 120, textAlignVertical: 'top' }} />
            <Field value={lYt} onChangeText={setLYt} placeholder={t('chYoutube')} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
            <View style={[st.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <Button title={t('clPostLesson')} icon="send" onPress={postLesson} disabled={busy || !lTitle.trim()} small />
              <Button title={t('cancel')} kind="ghost" onPress={() => setWriting(false)} small />
            </View>
          </View>
        ) : (
          <Button title={t('clNewLesson')} icon="edit" kind="soft" onPress={() => setWriting(true)} />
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
          <Empty text={t('clNoLessons')} />
        )
      ) : (
        <View style={[st.locked, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Icon name="lock" color={c.muted} size={18} />
          <Text style={[{ color: c.muted, flex: 1 }, align]}>{t('clLocked')}</Text>
        </View>
      )}

      {lead ? (
        <>
          <SectionTitle>{t('clRequests')}</SectionTitle>
          {data.pending.length ? (
            data.pending.map((p) => (
              <Person key={p.id} name={p.data.displayName || '—'}>
                <Button title={t('clAdmit')} small onPress={() => void act(() => admit(classId, p.id))} disabled={busy} />
                <Button title={t('chDecline')} kind="ghost" small onPress={() => void act(() => unenroll(classId, p.id))} disabled={busy} />
              </Person>
            ))
          ) : (
            <Text style={[{ color: c.muted }, align]}>{t('clNoRequests')}</Text>
          )}
          <SectionTitle>{t('clMembersList')}</SectionTitle>
          {data.members.length ? (
            data.members.map((p) => (
              <Person key={p.id} name={p.data.displayName || '—'}>
                <Button title={t('chRemove')} kind="ghost" small onPress={() => confirm(p.data.displayName || t('clClass'), t('chRemove'), t('chRemove'), () => unenroll(classId, p.id))} disabled={busy} />
              </Person>
            ))
          ) : (
            <Text style={[{ color: c.muted }, align]}>{t('clNoMembers')}</Text>
          )}
          <SectionTitle>{t('clTeacherTools')}</SectionTitle>
          <View style={st.tools}>
            <Button title={t('clEditTitle')} icon="edit" kind="soft" onPress={() => router.push({ pathname: '/class-edit', params: { id: classId } })} />
            <Button title={open ? t('clClose') : t('clReopen')} icon={open ? 'lock' : 'check'} kind="soft" onPress={() => void act(() => updateClass(classId, { status: open ? 'archived' : 'active' }))} disabled={busy} />
            <Button title={t('clDelete')} icon="trash" kind="ghost" onPress={() => confirm(t('clDelete'), t('clDeleteQ'), t('delete'), () => deleteClass(classId), () => router.back())} disabled={busy} />
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

function Fact({ icon, text }: { icon: 'person' | 'timer' | 'people'; text: string }) {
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
});
