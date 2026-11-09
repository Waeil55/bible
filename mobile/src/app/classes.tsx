// A church's classes and meetings. Meetings are open to every member of the church; a Sunday school class is its
// teacher's own students, who join with the code the teacher gives them (the box here, or a shared link that fills
// it in). The pastor sees every class, a teacher also their own closed ones; both open new classes and meetings.
import { Text } from '@/components/ScaledText';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { JoinWithCode } from '@/components/church/ClassCode';
import { Icon } from '@/components/Icon';
import { Button, Empty, ErrorView, Loading, SectionTitle, wide } from '@/components/ui';
import { churchClasses, classKind, getChurch, myClasses, myMembership, type ChurchClass, type Enrollment } from '@/lib/church';
import { myUid, type Doc } from '@/lib/cloud';
import { useAsync, useLang, useReloadOnReturn, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';

export default function ClassesScreen() {
  const { churchId, code } = useLocalSearchParams<{ churchId: string; code?: string }>();
  const id = String(churchId);
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const session = useApp((s) => s.session);
  const { data, error, loading, reload } = useAsync(async () => {
    const [ch, m] = await Promise.all([getChurch(id), myMembership(id)]);
    if (!ch) throw new Error(t('chChurchUnavailable'));
    const active = m?.status === 'active';
    const [classes, mine] = await Promise.all([churchClasses(id, m), active ? myClasses(id).catch(() => new Map<string, Enrollment['status']>()) : Promise.resolve(new Map<string, Enrollment['status']>())]);
    return { church: ch.data, m, classes, mine };
  }, [id, session?.userId]);
  useReloadOnReturn(reload);

  if (error && !data) return <ErrorView error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const { church, m, classes, mine } = data;
  const role = m?.status === 'active' ? m.role : null;
  const canOpen = church.status === 'active' && (role === 'pastor' || role === 'teacher');
  const me = myUid();
  // Yours first (the ones you lead, then the ones you are in), then the rest as they came.
  const rank = (k: Doc<ChurchClass>) => (k.data.teacherId === me ? 0 : mine.get(k.id) === 'active' ? 1 : 2);
  const sorted = [...classes].sort((a, b) => rank(a) - rank(b));
  const meetings = sorted.filter((k) => classKind(k.data) === 'meeting');
  const sunday = sorted.filter((k) => classKind(k.data) === 'class');
  const open = (k: string) => router.push({ pathname: '/class/[id]', params: { id: k } });

  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[st.pad, wide]}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.tint} />}>
      <Text style={[st.church, { color: c.text }, align]}>{church.name}</Text>
      <Text style={[{ color: c.muted, lineHeight: 21 }, align]}>{t('clIntro')}</Text>
      {!session ? (
        <View style={[st.note, { backgroundColor: c.chip }]}>
          <Text style={[{ color: c.text }, align]}>{t('clJoinChurchFirst')}</Text>
          <Button title={t('signIn')} small onPress={() => router.push('/login')} />
        </View>
      ) : !role ? (
        <View style={[st.note, { backgroundColor: c.chip }]}>
          <Text style={[{ color: c.text }, align]}>{m?.status === 'pending' ? t('chPending') : m?.status === 'banned' ? t('chBanned') : t('clJoinChurchFirst')}</Text>
          {!m ? <Button title={t('clGoToChurch')} kind="soft" small onPress={() => router.push({ pathname: '/church/[id]', params: { id } })} /> : null}
        </View>
      ) : null}
      {role && role !== 'pastor' && church.status === 'active' ? (
        <View style={{ marginTop: 14 }}>
          <JoinWithCode
            churchId={id}
            initial={code ? String(code) : ''}
            onJoined={(r) => {
              if (r.already) Alert.alert(r.title, t('clAlreadyIn'));
              open(r.classId);
            }}
          />
        </View>
      ) : null}
      {canOpen ? (
        <View style={[st.actions, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Button title={t('clNew')} icon="plus" onPress={() => router.push({ pathname: '/class-edit', params: { churchId: id, kind: 'class' } })} />
          <Button title={t('clNewMeeting')} icon="people" kind="soft" onPress={() => router.push({ pathname: '/class-edit', params: { churchId: id, kind: 'meeting' } })} />
        </View>
      ) : null}

      {classes.length ? (
        <>
          <SectionTitle>{t('clMeetings')}</SectionTitle>
          {meetings.length ? meetings.map((k) => <ClassCard key={k.id} k={k} mine={mine.get(k.id)} />) : <Text style={[st.none, { color: c.muted }, align]}>{t('clNoMeetings')}</Text>}
          <SectionTitle>{t('clSundaySchool')}</SectionTitle>
          {sunday.length ? sunday.map((k) => <ClassCard key={k.id} k={k} mine={mine.get(k.id)} />) : <Text style={[st.none, { color: c.muted }, align]}>{t('clNoClasses')}</Text>}
        </>
      ) : (
        <Empty text={t('clNone')} />
      )}
    </ScrollView>
  );
}

function ClassCard({ k, mine }: { k: Doc<ChurchClass>; mine?: Enrollment['status'] }) {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const d = k.data;
  const meeting = classKind(d) === 'meeting';
  const closed = d.status !== 'active';
  const badge = d.teacherId === myUid() ? (meeting ? t('clLeadBadge') : t('clTeachBadge')) : mine === 'active' ? t('clInBadge') : mine === 'pending' ? t('clPending') : null;
  const facts = [d.teacherName, meeting ? null : t('clStudents', { n: d.memberCount || 0 }), closed ? (meeting ? t('clMeetingClosed') : t('clClosed')) : null];
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/class/[id]', params: { id: k.id } })}
      accessibilityRole="button"
      style={({ pressed }) => [st.card, { backgroundColor: c.card, borderColor: c.border, opacity: closed ? 0.6 : pressed ? 0.8 : 1, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <View style={[st.icon, { backgroundColor: c.chip }]}>
        <Icon name={meeting ? 'people' : 'book'} color={c.tint} size={22} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[st.title, { color: c.text }, align]} numberOfLines={2}>{d.title}</Text>
        {d.schedule ? <Text style={[{ color: c.muted, fontSize: 14 }, align]} numberOfLines={1}>{d.schedule}</Text> : null}
        <Text style={[{ color: c.muted, fontSize: 13 }, align]} numberOfLines={1}>{facts.filter(Boolean).join(' · ')}</Text>
        {badge ? (
          <View style={[st.badge, { backgroundColor: c.chip, alignSelf: rtl ? 'flex-end' : 'flex-start' }]}>
            <Text style={{ color: c.tint, fontSize: 12, fontWeight: '700' }}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <Icon name={rtl ? 'left' : 'right'} color={c.muted} size={18} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  pad: { padding: 16, paddingBottom: 48 },
  church: { fontSize: 22, fontWeight: '800', marginBottom: 4 },
  note: { borderRadius: 12, padding: 12, gap: 8, marginTop: 12 },
  actions: { gap: 8, flexWrap: 'wrap', marginTop: 14 },
  none: { paddingVertical: 6, fontSize: 15 },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 12, alignItems: 'center', marginBottom: 10 },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700' },
  badge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, marginTop: 4 },
});
