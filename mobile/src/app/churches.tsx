// Discover (Task1 §12, §19): an intentional look beyond the reader's own church — find a church by name, city or
// language, and browse public posts, videos, Shorts and who is live now. Nothing private is ever listed here.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ChurchAvatar, PostCard, VideoTile, useToken } from '@/components/church/bits';
import { Icon } from '@/components/Icon';
import { Button, ChipRow, Chip, Empty, ErrorView, Field, Loading, Segmented, wide } from '@/components/ui';
import { discoverPosts, discoverVideos, listChurches, liveChurches, type Church, type Post, type Video } from '@/lib/church';
import type { Doc } from '@/lib/cloud';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';

type Tab = 'churches' | 'posts' | 'videos' | 'live';

export default function DiscoverScreen() {
  const c = useTheme();
  const t = useT();
  const [tab, setTab] = useState<Tab>('churches');
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.pad, wide]} keyboardShouldPersistTaps="handled">
      <Segmented value={tab} onChange={setTab} options={[
        { value: 'churches' as Tab, label: t('chChurches') }, { value: 'posts' as Tab, label: t('chPosts') },
        { value: 'videos' as Tab, label: t('chVideos') }, { value: 'live' as Tab, label: t('chLiveNow') },
      ]} />
      <View style={{ height: 14 }} />
      {tab === 'churches' ? <Churches /> : tab === 'posts' ? <Posts /> : tab === 'videos' ? <Videos /> : <Live />}
    </ScrollView>
  );
}

function ChurchRow({ d }: { d: Doc<Church> }) {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const mine = useApp((s) => s.prefs.churchId) === d.id;
  return (
    <Pressable onPress={() => router.push({ pathname: '/church/[id]', params: { id: d.id } })} style={({ pressed }) => [styles.row, { backgroundColor: c.card, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row', opacity: pressed ? 0.8 : 1 }]}>
      <ChurchAvatar church={d.data} size={44} />
      <View style={{ flex: 1, alignItems: rtl ? 'flex-end' : 'flex-start' }}>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>{d.data.name}</Text>
        <Text style={{ color: c.muted, fontSize: 13 }} numberOfLines={1}>
          {[d.data.city, d.data.country, d.data.language, mine ? t('chIsMine') : null].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {d.data.isLive ? <View style={styles.dot} /> : null}
      <Icon name={rtl ? 'left' : 'right'} color={c.muted} size={16} />
    </Pressable>
  );
}

function Churches() {
  const t = useT();
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const h = setTimeout(() => setTerm(q), 350);
    return () => clearTimeout(h);
  }, [q]);
  const { data, error, loading, reload } = useAsync(() => listChurches({ search: term }), [term]);
  return (
    <View style={{ gap: 10 }}>
      <Field value={q} onChangeText={setQ} placeholder={t('chSearch')} autoCorrect={false} returnKeyType="search" />
      {error ? <ErrorView error={error} onRetry={reload} /> : loading && !data ? <Loading /> : data && data.length ? data.map((d) => <ChurchRow key={d.id} d={d} />) : <Empty text={t('chNone')} />}
      <Button title={t('chRequest')} kind="ghost" onPress={() => router.push('/request-church')} />
    </View>
  );
}

function Posts() {
  const t = useT();
  const token = useToken();
  const [list, setList] = useState<Doc<Post>[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [more, setMore] = useState(false);
  const load = (after?: number) =>
    discoverPosts(after).then(
      (rows) => {
        setList((l) => (after && l ? [...l, ...rows] : rows));
        setMore(rows.length >= 15);
      },
      (e: Error) => setError(e),
    );
  useEffect(() => {
    void load();
  }, []);
  if (error) return <ErrorView error={error} onRetry={() => { setError(null); void load(); }} />;
  if (!list) return <Loading />;
  if (!list.length) return <Empty text={t('chNoPosts')} />;
  return (
    <View>
      {list.filter((p) => p.data.kind !== 'story').map((p) => <PostCard key={p.id} id={p.id} post={p.data} token={token} showChurch />)}
      {more ? <Button title={t('chLoadMore')} kind="soft" onPress={() => void load(list[list.length - 1].data.createdAt)} /> : null}
    </View>
  );
}

function Videos() {
  const t = useT();
  const [shorts, setShorts] = useState(false);
  const [list, setList] = useState<Doc<Video>[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [more, setMore] = useState(false);
  const load = (after?: number) =>
    discoverVideos(shorts, after).then(
      (rows) => {
        setList((l) => (after && l ? [...l, ...rows] : rows));
        setMore(rows.length >= 15);
      },
      (e: Error) => setError(e),
    );
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shorts]);
  const pick = (v: boolean) => {
    if (v === shorts) return;
    setList(null);
    setShorts(v);
  };
  return (
    <View>
      <ChipRow>
        <Chip label={t('chVideos')} active={!shorts} onPress={() => pick(false)} />
        <Chip label={t('chShorts')} active={shorts} onPress={() => pick(true)} />
      </ChipRow>
      {error ? <ErrorView error={error} onRetry={() => { setError(null); void load(); }} /> : !list ? <Loading /> : list.length ? (
        <>
          {list.map((v) => <VideoTile key={v.id} v={v.data} showChurch />)}
          {more ? <Button title={t('chLoadMore')} kind="soft" onPress={() => void load(list[list.length - 1].data.publishedAt)} /> : null}
        </>
      ) : <Empty text={t('chNoVideos')} />}
    </View>
  );
}

function Live() {
  const t = useT();
  const { data, error, loading, reload } = useAsync(() => liveChurches(), []);
  if (error) return <ErrorView error={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;
  if (!data || !data.length) return <Empty text={t('chNoLive')} />;
  return <View style={{ gap: 10 }}>{data.map((d) => <ChurchRow key={d.id} d={d} />)}</View>;
}

const styles = StyleSheet.create({
  pad: { padding: 16, paddingBottom: 48 },
  row: { alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#d62d20' },
});
