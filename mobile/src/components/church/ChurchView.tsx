// One church's page (Task1 §12): its live stream, stories, posts, videos and profile, with the actions this reader
// may take — choose it as their church, join or leave, post (pastor and teachers), manage it (pastor).
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import {
  choose, churchFeed, churchVideos, getChurch, isLiveStory, isOwner, join, leave, myMembership, type Church, type Membership, type Post, type Video,
} from '../../lib/church';
import type { Doc } from '../../lib/cloud';
import { useLang, useT, useTheme } from '../../lib/hooks';
import { useApp } from '../../lib/store';
import { Icon } from '../Icon';
import { Button, Empty, ErrorView, Loading, Segmented, wide } from '../ui';
import { ChurchAvatar, PostCard, VideoThumb, VideoTile, ago, useToken } from './bits';

type Tab = 'posts' | 'videos' | 'about';

export function ChurchView({ churchId, bottom = 48 }: { churchId: string; bottom?: number }) {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const session = useApp((s) => s.session);
  const mine = useApp((s) => s.prefs.churchId) === churchId;
  const blocked = useApp((s) => s.prefs.blocked);
  const token = useToken();
  const [tab, setTab] = useState<Tab>('posts');
  const [church, setChurch] = useState<Church | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [posts, setPosts] = useState<Doc<Post>[]>([]);
  const [more, setMore] = useState(false);
  const [videos, setVideos] = useState<Doc<Video>[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [tick, setTick] = useState(0);
  // Loads again when the church, the reader or `tick` (a refresh) changes; only the latest load is kept.
  useEffect(() => {
    let live = true;
    fetchChurch(churchId).then(
      (r) => {
        if (!live) return;
        setChurch(r.church);
        setMembership(r.membership);
        setPosts(r.feed);
        setMore(r.feed.length >= 15);
        setVideos(null);
        setError(null);
        setLoading(false);
      },
      (e: unknown) => {
        if (!live) return;
        setError(e instanceof Error ? e : new Error(String(e)));
        setLoading(false);
      },
    );
    return () => {
      live = false;
    };
  }, [churchId, session?.userId, tick]);
  const load = useCallback(() => {
    setLoading(true);
    setTick((x) => x + 1);
  }, []);
  useEffect(() => {
    if (tab === 'videos' && videos === null) churchVideos(churchId).then(setVideos, () => setVideos([]));
  }, [tab, videos, churchId]);

  const loadMore = async () => {
    const last = posts[posts.length - 1];
    if (!last) return;
    const next = await churchFeed(churchId, membership, last.data.createdAt).catch(() => []);
    setPosts((p) => [...p, ...next]);
    setMore(next.length >= 15);
  };

  if (loading && !church) return <Loading />;
  if (error && !church) return <ErrorView error={error} onRetry={load} />;
  if (!church) return <Empty text={t('chChurchUnavailable')} />;

  const role = membership?.status === 'active' ? membership.role : null;
  const canPost = church.status === 'active' && (role === 'pastor' || role === 'teacher');
  const stories = posts.filter((p) => isLiveStory(p.data) && !blocked[p.data.authorId]);
  const feed = posts.filter((p) => p.data.kind !== 'story');

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      load();
    } catch (e) {
      Alert.alert(church.name, e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const doJoin = () => {
    if (!session) return router.push('/login');
    void act(() => join(churchId, church));
  };
  const doLeave = () =>
    Alert.alert(t('chLeave'), t('chLeaveQ'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('chLeave'), style: 'destructive', onPress: () => void act(() => leave(churchId)) },
    ]);

  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[st.pad, wide, { paddingBottom: bottom }]}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={c.tint} />}>
      <View style={[st.header, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <ChurchAvatar church={church} size={64} />
        <View style={{ flex: 1, alignItems: rtl ? 'flex-end' : 'flex-start' }}>
          <Text style={[st.name, { color: c.text }, align]}>{church.name}</Text>
          <Text style={[{ color: c.muted, fontSize: 14 }, align]}>
            {[church.city, church.country, t('chMembers', { n: church.memberCount || 0 })].filter(Boolean).join(' · ')}
          </Text>
          {mine ? <Text style={{ color: c.tint, fontWeight: '700', marginTop: 2 }}>{t('chIsMine')}</Text> : null}
        </View>
      </View>

      {church.status === 'pending' ? <Banner text={t('chStatusPending')} /> : null}
      {church.status === 'suspended' ? <Banner text={t('chStatusSuspended')} /> : null}

      {church.live ? (
        <View style={[st.live, { backgroundColor: c.card, borderColor: '#d62d20' }]}>
          <Text style={[st.liveLabel, align]}>{t('chLiveNow')}</Text>
          <VideoThumb youtubeId={church.live.videoId} title={church.live.title} live />
          <Text style={[{ color: c.text, fontWeight: '700' }, align]} numberOfLines={2}>{church.live.title}</Text>
        </View>
      ) : church.upcoming ? (
        <Pressable onPress={() => router.push({ pathname: '/video', params: { id: church.upcoming!.videoId, title: church.upcoming!.title } })} style={[st.upcoming, { backgroundColor: c.card, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Icon name="live" color={c.tint} size={20} />
          <View style={{ flex: 1 }}>
            <Text style={[{ color: c.tint, fontWeight: '800', fontSize: 13 }, align]}>{t('chUpcoming')}</Text>
            <Text style={[{ color: c.text }, align]} numberOfLines={1}>{church.upcoming.title}</Text>
            {church.upcoming.at ? <Text style={[{ color: c.muted, fontSize: 13 }, align]}>{new Date(church.upcoming.at).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}</Text> : null}
          </View>
        </Pressable>
      ) : null}

      <View style={st.actions}>
        {!mine ? <Button title={t('chMakeMine')} icon="church" onPress={() => choose(churchId)} small /> : null}
        {church.status === 'active' && !membership ? <Button title={t('chJoin')} icon="people" kind="soft" onPress={doJoin} small disabled={busy} /> : null}
        {membership?.status === 'pending' ? <Text style={{ color: c.muted }}>{t('chPending')}</Text> : null}
        {membership?.status === 'banned' ? <Text style={{ color: c.muted }}>{t('chBanned')}</Text> : null}
        {canPost ? <Button title={t('chNew')} icon="edit" onPress={() => router.push({ pathname: '/compose', params: { churchId } })} small /> : null}
        {church.status === 'active' ? <Button title={t('clClasses')} icon="book" kind="soft" onPress={() => router.push({ pathname: '/classes', params: { churchId } })} small /> : null}
        {role === 'pastor' || role === 'teacher' || isOwner() ? <Button title={role === 'teacher' ? t('chManageMembers') : t('chAdmin')} icon="shield" kind="soft" onPress={() => router.push({ pathname: '/church-admin', params: { id: churchId } })} small /> : null}
        {busy ? <ActivityIndicator color={c.tint} /> : null}
      </View>

      {stories.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 4, flexDirection: rtl ? 'row-reverse' : 'row' }}>
          {stories.map((p) => (
            <Pressable key={p.id} onPress={() => router.push({ pathname: '/post/[id]', params: { id: p.id } })} style={[st.story, { borderColor: c.tint, backgroundColor: c.card }]}>
              <Text style={{ color: c.text, fontSize: 13 }} numberOfLines={4}>{p.data.text || t('chStory')}</Text>
              <Text style={{ color: c.muted, fontSize: 11 }}>{ago(p.data.createdAt, lang)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <View style={{ marginVertical: 12 }}>
        <Segmented value={tab} onChange={setTab} options={[{ value: 'posts' as Tab, label: t('chPosts') }, { value: 'videos' as Tab, label: t('chVideos') }, { value: 'about' as Tab, label: t('chAbout') }]} />
      </View>

      {tab === 'posts' ? (
        feed.length ? (
          <>
            {feed.map((p) => <PostCard key={p.id} id={p.id} post={p.data} token={token} />)}
            {more ? <Button title={t('chLoadMore')} kind="soft" onPress={() => void loadMore()} /> : null}
          </>
        ) : (
          <Empty text={t('chNoPosts')} />
        )
      ) : null}

      {tab === 'videos' ? (
        videos === null ? <Loading /> : (
          <>
            {church.youtubeChannelId && !church.live ? (
              <Button title={t('chLivePage')} icon="live" kind="soft" onPress={() => router.push({ pathname: '/video', params: { channel: church.youtubeChannelId!, title: church.name } })} />
            ) : null}
            <View style={{ height: 10 }} />
            {videos.length ? videos.map((v) => <VideoTile key={v.id} v={v.data} />) : <Empty text={t('chNoVideos')} />}
          </>
        )
      ) : null}

      {tab === 'about' ? (
        <View style={{ gap: 10 }}>
          {church.about ? <Text style={[{ color: c.text, fontSize: 16, lineHeight: 25 }, align]}>{church.about}</Text> : null}
          {church.pastorName ? <Line label={t('chPastorLabel')} value={church.pastorName} /> : null}
          <Line label={t('chTeachersN')} value={t('chTeachers', { n: church.teacherCount || 0 })} />
          {church.language ? <Line label={t('language')} value={church.language} /> : null}
          {church.website ? <Line label={t('chWebsite')} value={church.website} onPress={() => /^https?:\/\//.test(church.website!) && void Linking.openURL(church.website!)} /> : null}
          {church.contact ? <Line label={t('chContact')} value={church.contact} /> : null}
          {membership && membership.role !== 'pastor' && membership.status !== 'banned' ? <Button title={t('chLeave')} kind="ghost" onPress={doLeave} /> : null}
          <Button title={t('chReport')} icon="flag" kind="ghost" onPress={() => router.push({ pathname: '/report', params: { target: `churches/${churchId}` } })} />
        </View>
      ) : null}
    </ScrollView>
  );
}

function Banner({ text }: { text: string }) {
  const c = useTheme();
  return (
    <View style={[st.banner, { backgroundColor: c.chip }]}>
      <Text style={{ color: c.text, textAlign: 'center' }}>{text}</Text>
    </View>
  );
}

function Line({ label, value, onPress }: { label: string; value: string; onPress?: () => void }) {
  const c = useTheme();
  const rtl = useLang() === 'ar';
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: 8 }}>
      <Text style={{ color: c.muted, fontWeight: '700' }}>{label}</Text>
      <Text style={{ color: onPress ? c.tint : c.text, flex: 1, textAlign: rtl ? 'right' : 'left' }}>{value}</Text>
    </Pressable>
  );
}

/** The church, the reader's membership in it and the first page of its feed. */
async function fetchChurch(churchId: string) {
  const [ch, membership] = await Promise.all([getChurch(churchId), myMembership(churchId)]);
  if (!ch) throw new Error('This church is not available.');
  return { church: ch.data, membership, feed: await churchFeed(churchId, membership) };
}

const st = StyleSheet.create({
  pad: { padding: 16 },
  header: { alignItems: 'center', gap: 14, marginBottom: 12 },
  name: { fontSize: 24, fontWeight: '800' },
  banner: { borderRadius: 12, padding: 12, marginBottom: 12 },
  live: { borderRadius: 16, borderWidth: 2, padding: 12, gap: 8, marginBottom: 12 },
  liveLabel: { color: '#d62d20', fontWeight: '800', fontSize: 13 },
  upcoming: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 10, alignItems: 'center', marginBottom: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 8 },
  story: { width: 110, height: 140, borderRadius: 16, borderWidth: 2, padding: 10, justifyContent: 'space-between' },
});
