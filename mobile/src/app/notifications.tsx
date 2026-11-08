// The reader's notifications (Task1 §23), written by the backend about things they may see: replies, reactions,
// invitations, role changes, approvals. Kept 60 days (Firestore TTL).
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ago } from '@/components/church/bits';
import { badgeName } from '@/components/church/classroom';
import { Icon, type IconName } from '@/components/Icon';
import { Button, Empty, ErrorView, Loading, wide } from '@/components/ui';
import { markRead, notifications, type Notice } from '@/lib/church';
import type { Doc } from '@/lib/cloud';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';

export default function NotificationsScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const session = useApp((s) => s.session);
  const { data, error, loading, reload } = useAsync(() => notifications(), [session?.userId]);
  if (!session) return <View style={{ flex: 1, backgroundColor: c.bg }}><Empty text={t('chSignInFirst')} /><Button title={t('signIn')} onPress={() => router.push('/login')} /></View>;
  if (error) return <ErrorView error={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;
  if (!data?.length) return <View style={{ flex: 1, backgroundColor: c.bg }}><Empty text={t('chNoNotifications')} /></View>;

  const role = (r?: string) => (r === 'pastor' ? t('rolePastor') : r === 'teacher' ? t('roleTeacher') : t('roleMember'));
  const describe = (n: Notice): [IconName, string] => {
    switch (n.kind) {
      case 'comment': return ['comment', t('nComment', { name: n.name || '' })];
      case 'reply': return ['comment', t('nReply', { name: n.name || '' })];
      case 'reactions': return ['heart', t('nReactions', { n: n.count || 1 })];
      case 'invitation': return ['mail', t('nInvitation', { name: n.inviterName || '', role: role(n.role) })];
      case 'invitationAccepted': return ['check', t('nInvitationAccepted', { name: n.name || '' })];
      case 'membershipApproved': return ['people', t('nMembershipApproved')];
      case 'roleChanged': return ['shield', t('nRoleChanged', { role: role(n.role) })];
      case 'churchApproved': return ['church', t('nChurchApproved')];
      case 'churchDeclined': return ['church', t('nChurchDeclined', { note: n.note || '' })];
      case 'churchSuspended': return ['church', t('nChurchSuspended', { note: n.note || '' })];
      case 'channelRequest': return ['video', t('nChannelRequest')];
      case 'urgentReport': return ['flag', t('nUrgentReport')];
      case 'budget': return ['info', t('nBudget', { cost: n.cost ?? '', budget: n.budget ?? '' })];
      case 'classRequest': return ['people', t('nClassRequest', { name: n.name || '', cls: n.className || '' })];
      case 'classApproved': return ['check', t('nClassApproved', { cls: n.className || '' })];
      case 'classJoined': return ['people', t('nClassJoined', { name: n.name || '', cls: n.className || '' })];
      case 'lesson': return ['book', t('nLesson', { cls: n.className || '', title: n.title || '' })];
      case 'classStudy': return ['eye', t('nClassStudy', { cls: n.className || '', title: n.title || '' })];
      case 'classHand': return ['hand', t('nClassHand', { name: n.name || '', cls: n.className || '' })];
      case 'classBadge': return ['medal', t('nClassBadge', { badge: badgeName(n.badge || '', lang) })];
      case 'classPrize': return ['trophy', t('nClassPrize', { place: t(n.place === 2 ? 'crPlace2' : n.place === 3 ? 'crPlace3' : 'crPlace1'), title: n.title || '' })];
      case 'classComment': return ['comment', t('nClassComment', { name: n.name || '' })];
      case 'classReactions': return ['heart', t('nClassReactions', { n: n.count || 1 })];
      case 'classChallenge': return ['bolt', t('nClassChallenge', { cls: n.className || '', title: n.title || '' })];
      case 'classExam': return ['exam', t('nClassExam', { cls: n.className || '', title: n.title || '' })];
      case 'classExamDone': return ['exam', t('nClassExamDone', { name: n.name || '', title: n.title || '', r: n.right ?? 0, n: n.total ?? 0 })];
      default: return ['bell', t('nOther')];
    }
  };
  const open = (d: Doc<Notice>) => {
    if (!d.data.read) void markRead(d.id).catch(() => undefined);
    const n = d.data;
    if (n.postId) router.push({ pathname: '/post/[id]', params: { id: n.postId } });
    else if (n.classId && n.challengeId) router.push({ pathname: n.kind === 'classExam' || n.kind === 'classExamDone' ? '/class-exam' : '/class-challenge', params: { id: n.classId, ch: n.challengeId } });
    else if (n.classId && n.kind === 'classHand') router.push({ pathname: '/class-hands', params: { id: n.classId } });
    else if (n.classId && (n.kind === 'classComment' || n.kind === 'classReactions')) router.push({ pathname: '/class-feed', params: { id: n.classId, item: n.itemId || '' } });
    else if (n.classId && n.kind === 'classBadge') router.push({ pathname: '/class-board', params: { id: n.classId } });
    else if (n.classId && n.kind === 'classStudy') router.push({ pathname: '/class-study', params: { id: n.classId } });
    else if (n.classId) router.push({ pathname: '/class/[id]', params: { id: n.classId } });
    else if (n.kind === 'invitation') router.push('/invite');
    else if (n.kind === 'channelRequest' || n.kind === 'urgentReport' || n.kind === 'budget') router.push('/owner');
    else if (n.churchId) router.push({ pathname: '/church/[id]', params: { id: n.churchId } });
  };

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.pad, wide]}>
      {data.map((d) => {
        const [icon, text] = describe(d.data);
        return (
          <Pressable key={d.id} onPress={() => open(d)} style={({ pressed }) => [styles.row, { backgroundColor: d.data.read ? c.card : c.chip, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row', opacity: pressed ? 0.8 : 1 }]}>
            <Icon name={icon} color={c.tint} size={20} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 15, lineHeight: 21, textAlign: rtl ? 'right' : 'left', fontWeight: d.data.read ? '400' : '700' }}>{text}</Text>
              <Text style={{ color: c.muted, fontSize: 12, textAlign: rtl ? 'right' : 'left' }}>{d.data.createdAt ? ago(d.data.createdAt, lang) : ''}</Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 16, gap: 8, paddingBottom: 48 },
  row: { alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
});
