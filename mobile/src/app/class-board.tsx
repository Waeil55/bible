// The class's leaderboard and badges (?id=class): everyone's points and streak, and the reader's own badges, earned
// and still to earn.
import { Text } from '@/components/ScaledText';
import { Stack, useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { BadgeChip, useClassAccess, useRtl } from '@/components/church/classroom';
import { Icon } from '@/components/Icon';
import { Empty, ErrorView, Loading, SectionTitle, wide } from '@/components/ui';
import { BADGES, leaderboard, type Progress } from '@/lib/classroom';
import { myUid, type Doc } from '@/lib/cloud';
import { useAsync, useT, useTheme } from '@/lib/hooks';

export default function ClassBoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const classId = String(id);
  const c = useTheme();
  const t = useT();
  const { align, row } = useRtl();
  const access = useClassAccess(classId);
  const canRead = access.data?.canRead ?? false;
  const board = useAsync(() => (canRead ? leaderboard(classId) : Promise.resolve([] as Doc<Progress>[])), [classId, canRead]);
  const me = myUid();

  if (access.error && !access.data) return <ErrorView error={access.error} onRetry={access.reload} />;
  if (!access.data) return <Loading />;
  if (!canRead) return <Empty text={t('clLocked')} />;
  const rows = board.data || [];
  const mine = rows.find((r) => r.id === me)?.data || null;
  const medal = ['#d9a92a', '#b9bcc4', '#b87333'];

  return (
    <>
      <Stack.Screen options={{ title: t('crBoard') }} />
      <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[st.pad, wide]} refreshControl={<RefreshControl refreshing={board.loading} onRefresh={board.reload} tintColor={c.tint} />}>
        <Text style={[{ color: c.muted, lineHeight: 21 }, align]}>{t('crBoardIntro')}</Text>
        {mine ? (
          <View style={[st.me, { backgroundColor: c.card, borderColor: c.gold }]}>
            <View style={[row, { gap: 14, alignItems: 'center' }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[{ color: c.text, fontWeight: '800', fontSize: 18 }, align]}>{t('crMyProgress')}</Text>
                <Text style={[{ color: c.muted }, align]}>{t('crRank', { n: rows.findIndex((r) => r.id === me) + 1 })}</Text>
              </View>
              <View style={{ alignItems: 'center' }}>
                <Text style={{ color: c.tint, fontWeight: '800', fontSize: 24 }}>{mine.points || 0}</Text>
                <Text style={{ color: c.muted, fontSize: 12 }}>{t('crPoints', { n: mine.points || 0 }).replace(/^\S+\s*/, '')}</Text>
              </View>
              <View style={{ alignItems: 'center' }}>
                <Icon name="flame" color={mine.streak ? '#e0702a' : c.muted} size={24} />
                <Text style={{ color: c.text, fontWeight: '800' }}>{mine.streak || 0}</Text>
              </View>
            </View>
          </View>
        ) : null}
        <SectionTitle>{t('crBoard')}</SectionTitle>
        {board.loading && !board.data ? <Loading /> : !rows.length ? <Text style={[{ color: c.muted }, align]}>{t('crNoBoard')}</Text> : rows.map((r, i) => (
          <View key={r.id} style={[st.row, row, { backgroundColor: r.id === me ? c.chip : c.card, borderColor: c.border }]}>
            <View style={[st.rankWrap, { backgroundColor: i < 3 ? medal[i] : 'transparent' }]}>
              <Text style={[st.rank, { color: i < 3 ? '#fff' : c.muted }]}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[{ color: c.text, fontWeight: r.id === me ? '800' : '600', fontSize: 16 }, align]} numberOfLines={1}>{r.id === me ? t('crYou') : r.data.name || '—'}</Text>
              <Text style={[{ color: c.muted, fontSize: 12.5 }, align]}>{[r.data.streak ? t('crStreak', { n: r.data.streak }) : null, r.data.badges?.length ? `${r.data.badges.length} ${t('crBadges')}` : null].filter(Boolean).join(' · ')}</Text>
            </View>
            <Text style={{ color: c.tint, fontWeight: '800', fontSize: 16 }}>{r.data.points || 0}</Text>
          </View>
        ))}
        <SectionTitle>{t('crBadges')}</SectionTitle>
        <View style={[st.badges, row]}>
          {BADGES.map((b) => <BadgeChip key={b} badge={b} earned={Boolean(mine?.badges?.includes(b))} />)}
        </View>
      </ScrollView>
    </>
  );
}

const st = StyleSheet.create({
  pad: { padding: 16, gap: 8, paddingBottom: 60 },
  me: { borderRadius: 16, borderWidth: 1.5, padding: 14, marginTop: 8 },
  row: { alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, marginBottom: 6 },
  rankWrap: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  rank: { fontWeight: '800' },
  badges: { flexWrap: 'wrap', gap: 8 },
});
