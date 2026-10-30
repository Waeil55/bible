// A church's classes (Sunday school, Bible study, catechism…): the open ones for everyone, closed ones for the pastor
// and their teacher, and a way for them to open a new one. Joining and the lessons are on each class's page.
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, Empty, ErrorView, Loading, wide } from '@/components/ui';
import { churchClasses, getChurch, myMembership, type ChurchClass } from '@/lib/church';
import type { Doc } from '@/lib/cloud';
import { useAsync, useLang, useReloadOnReturn, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';

export default function ClassesScreen() {
  const { churchId } = useLocalSearchParams<{ churchId: string }>();
  const id = String(churchId);
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const session = useApp((s) => s.session);
  const { data, error, loading, reload } = useAsync(async () => {
    const [ch, m] = await Promise.all([getChurch(id), myMembership(id)]);
    if (!ch) throw new Error(t('chUnavailable'));
    return { church: ch.data, m, classes: await churchClasses(id, m) };
  }, [id, session?.userId]);
  useReloadOnReturn(reload);

  if (error && !data) return <ErrorView error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const { church, m, classes } = data;
  const role = m?.status === 'active' ? m.role : null;
  const canOpen = church.status === 'active' && (role === 'pastor' || role === 'teacher');

  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[st.pad, wide]}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.tint} />}>
      <Text style={[st.church, { color: c.text }, align]}>{church.name}</Text>
      <Text style={[{ color: c.muted, lineHeight: 21 }, align]}>{t('clIntro')}</Text>
      {!role ? (
        <View style={[st.note, { backgroundColor: c.chip }]}>
          <Text style={[{ color: c.text }, align]}>{m?.status === 'pending' ? t('chPending') : t('clJoinChurchFirst')}</Text>
          {!m ? <Button title={t('clGoToChurch')} kind="soft" small onPress={() => router.push({ pathname: '/church/[id]', params: { id } })} /> : null}
        </View>
      ) : null}
      {canOpen ? (
        <View style={{ marginTop: 12 }}>
          <Button title={t('clNew')} icon="plus" onPress={() => router.push({ pathname: '/class-edit', params: { churchId: id } })} />
        </View>
      ) : null}
      <View style={{ height: 12 }} />
      {classes.length ? classes.map((k) => <ClassCard key={k.id} k={k} />) : <Empty text={t('clNone')} />}
    </ScrollView>
  );
}

function ClassCard({ k }: { k: Doc<ChurchClass> }) {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const d = k.data;
  const closed = d.status !== 'active';
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/class/[id]', params: { id: k.id } })}
      accessibilityRole="button"
      style={[st.card, { backgroundColor: c.card, borderColor: c.border, opacity: closed ? 0.6 : 1, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <View style={[st.icon, { backgroundColor: c.chip }]}>
        <Icon name="book" color={c.tint} size={22} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[st.title, { color: c.text }, align]} numberOfLines={2}>{d.title}</Text>
        {d.schedule ? <Text style={[{ color: c.muted, fontSize: 14 }, align]} numberOfLines={1}>{d.schedule}</Text> : null}
        <Text style={[{ color: c.muted, fontSize: 13 }, align]} numberOfLines={1}>
          {[d.teacherName, t('clStudents', { n: d.memberCount || 0 }), closed ? t('clClosed') : d.access === 'open' ? t('clOpen') : t('clApproval')].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Icon name={rtl ? 'left' : 'right'} color={c.muted} size={18} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  pad: { padding: 16, paddingBottom: 48 },
  church: { fontSize: 22, fontWeight: '800', marginBottom: 4 },
  note: { borderRadius: 12, padding: 12, gap: 8, marginTop: 12 },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 12, alignItems: 'center', marginBottom: 10 },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700' },
});
