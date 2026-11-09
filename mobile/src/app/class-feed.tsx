// The class feed (?id=class): the teacher's posts, new lessons, the study, challenge and exam results and notable
// badges, each to like, love, say amen to or pray for, to comment on and to share.
import { Text, TextInput } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';

import { badgeName, useClassAccess, useRtl } from '@/components/church/classroom';
import { ago } from '@/components/church/bits';
import { Icon, type IconName } from '@/components/Icon';
import { Button, Empty, ErrorView, Loading, wide } from '@/components/ui';
import {
  FEED_REACTIONS, addFeedComment, deleteFeedComment, deleteFeedItem, feed as loadFeed, feedComments, myFeedReaction, postToFeed, reactToFeed,
  type FeedComment, type FeedItem, type FeedReaction,
} from '@/lib/classroom';
import { myUid, type Doc } from '@/lib/cloud';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';

export default function ClassFeedScreen() {
  const p = useLocalSearchParams<{ id: string; item?: string }>();
  const classId = String(p.id);
  const c = useTheme();
  const t = useT();
  const { align, row } = useRtl();
  const access = useClassAccess(classId);
  const canRead = access.data?.canRead ?? false;
  const lead = access.data?.lead ?? false;
  const [items, setItems] = useState<Doc<FeedItem>[]>([]);
  const [more, setMore] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      loadFeed(classId).then(
        (f) => {
          setItems(f);
          setMore(f.length >= 20);
          setError(null);
          setLoaded(true);
          setLoading(false);
        },
        (e: unknown) => {
          setError(e instanceof Error ? e : new Error(String(e)));
          setLoaded(true);
          setLoading(false);
        },
      ),
    [classId],
  );
  useEffect(() => {
    if (canRead) void load();
  }, [canRead, load]);
  const loadMore = async () => {
    const last = items[items.length - 1];
    if (!last) return;
    const next = await loadFeed(classId, last.data.createdAt).catch(() => []);
    setItems((x) => [...x, ...next]);
    setMore(next.length >= 20);
  };
  const post = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await postToFeed(classId, text);
      setText('');
      await load();
    } catch (e) {
      Alert.alert(t('crPost'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (access.error && !access.data) return <ErrorView error={access.error} onRetry={access.reload} />;
  if (!access.data) return <Loading />;
  if (!canRead) return <Empty text={t('clLocked')} />;
  if (error && !loaded) return <ErrorView error={error} onRetry={load} />;
  if (!loaded) return <Loading />;
  const k = access.data.k;

  return (
    <>
      <Stack.Screen options={{ title: t('crFeed') }} />
      <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[st.pad, wide]} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading && loaded} onRefresh={() => { setLoading(true); void load(); }} tintColor={c.tint} />}>
        {lead && access.data.open ? (
          <View style={[st.compose, { backgroundColor: c.card, borderColor: c.border }]}>
            <TextInput value={text} onChangeText={setText} placeholder={t('crPostPh')} placeholderTextColor={c.muted} multiline maxLength={3000} style={[st.input, { color: c.text }, align]} />
            <View style={[row, { justifyContent: 'flex-end' }]}>
              {busy ? <ActivityIndicator color={c.tint} /> : <Button title={t('crPublish')} icon="send" small onPress={() => void post()} disabled={!text.trim()} />}
            </View>
          </View>
        ) : null}
        {!items.length ? <Empty text={t('crNoFeed')} /> : items.map((d) => <FeedCard key={d.id} classId={classId} d={d} lead={lead} churchName={k.churchName || ''} className={k.title} open={p.item === d.id} onChanged={load} />)}
        {more ? <Button title={t('next')} kind="soft" onPress={() => void loadMore()} /> : null}
      </ScrollView>
    </>
  );
}

const REACTION_ICON: Record<FeedReaction, IconName> = { like: 'like', love: 'love', amen: 'check', pray: 'pray' };

function FeedCard({ classId, d, lead, churchName, className, open, onChanged }: { classId: string; d: Doc<FeedItem>; lead: boolean; churchName: string; className: string; open?: boolean; onChanged: () => void }) {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const { align, row } = useRtl();
  const blocked = useApp((s) => s.prefs.blocked);
  const x = d.data;
  const me = myUid();
  const [mine, setMine] = useState<FeedReaction | null>(null);
  const [counts, setCounts] = useState<Partial<Record<FeedReaction, number>>>(x.reactions || {});
  const [showComments, setShowComments] = useState(Boolean(open));
  const [comments, setComments] = useState<Doc<FeedComment>[] | null>(null);
  const [commentCount, setCommentCount] = useState(x.commentCount || 0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void myFeedReaction(classId, d.id).then(setMine, () => undefined);
  }, [classId, d.id]);
  useEffect(() => {
    if (showComments && comments === null) void feedComments(classId, d.id).then(setComments, () => setComments([]));
  }, [showComments, comments, classId, d.id]);
  if (blocked[x.by]) return null;

  const react = async (kind: FeedReaction) => {
    const next = mine === kind ? null : kind;
    const prev = mine;
    setMine(next);
    setCounts((cs) => {
      const out = { ...cs };
      if (prev) out[prev] = Math.max(0, (out[prev] || 0) - 1);
      if (next) out[next] = (out[next] || 0) + 1;
      return out;
    });
    try {
      await reactToFeed(classId, d.id, next);
    } catch (e) {
      setMine(prev);
      Alert.alert(t('crFeed'), e instanceof Error ? e.message : String(e));
    }
  };
  const comment = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await addFeedComment(classId, d.id, text);
      setText('');
      setComments(await feedComments(classId, d.id));
      setCommentCount((n) => n + 1);
    } catch (e) {
      Alert.alert(t('crFeed'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const removeComment = (cm: Doc<FeedComment>) => Alert.alert(t('crFeed'), t('chDeleteQ'), [
    { text: t('cancel'), style: 'cancel' },
    { text: t('delete'), style: 'destructive', onPress: () => void deleteFeedComment(classId, d.id, cm.id).then(async () => { setComments(await feedComments(classId, d.id)); setCommentCount((n) => Math.max(0, n - 1)); }) },
  ]);
  const share = () => {
    const body = kindTitle() + (x.title ? `: ${x.title}` : '');
    void Share.share({ message: t('crShareText', { title: body, text: (x.text || winnersLine() || '').slice(0, 600), cls: className, church: churchName }) }).catch(() => undefined);
  };
  const del = () => Alert.alert(t('crFeed'), t('crDeletePostQ'), [
    { text: t('cancel'), style: 'cancel' },
    { text: t('delete'), style: 'destructive', onPress: () => void deleteFeedItem(classId, d.id).then(onChanged) },
  ]);
  const kindTitle = () => (x.kind === 'lesson' ? t('crFeedLesson') : x.kind === 'study' ? t('crFeedStudy') : x.kind === 'challenge' ? t('crFeedChallenge') : x.kind === 'exam' ? t('crFeedExam') : x.kind === 'badge' ? t('crFeedBadge', { name: x.byName || '', badge: badgeName(x.refId || '', lang) }) : t('crFeedPost'));
  const kindIcon = (): IconName => (x.kind === 'lesson' ? 'book' : x.kind === 'study' ? 'eye' : x.kind === 'challenge' ? 'bolt' : x.kind === 'exam' ? 'exam' : x.kind === 'badge' ? 'medal' : 'feed');
  const winnersLine = () => (x.data?.winners?.length ? t('crWinnersLine', { names: x.data.winners.map((w) => w.name || '—').join(lang === 'ar' ? '، ' : ', ') }) : '');
  const openRef = () => {
    if (x.kind === 'study') router.push({ pathname: '/class-study', params: { id: classId } });
    else if (x.kind === 'challenge' && x.refId) router.push({ pathname: '/class-challenge', params: { id: classId, ch: x.refId } });
    else if (x.kind === 'exam' && x.refId) router.push({ pathname: '/class-exam', params: { id: classId, ch: x.refId } });
    else if (x.kind === 'lesson') router.push({ pathname: '/class/[id]', params: { id: classId } });
    else if (x.kind === 'badge') router.push({ pathname: '/class-board', params: { id: classId } });
  };

  return (
    <View style={[st.card, { backgroundColor: c.card, borderColor: x.kind === 'badge' ? c.gold : c.border }]}>
      <Pressable onPress={x.kind !== 'post' ? openRef : undefined} onLongPress={lead ? del : undefined}>
        <View style={[row, { alignItems: 'center', gap: 10 }]}>
          <View style={[st.iconWrap, { backgroundColor: c.chip }]}><Icon name={kindIcon()} color={x.kind === 'badge' ? c.gold : c.tint} size={18} /></View>
          <View style={{ flex: 1 }}>
            <Text style={[{ color: c.text, fontWeight: '800' }, align]} numberOfLines={2}>{x.kind === 'post' ? x.byName || '' : kindTitle()}</Text>
            <Text style={[{ color: c.muted, fontSize: 12.5 }, align]}>{[x.kind !== 'post' && x.kind !== 'badge' ? x.byName : null, x.createdAt ? ago(x.createdAt, lang) : null].filter(Boolean).join(' · ')}</Text>
          </View>
        </View>
        {x.title && x.kind !== 'badge' ? <Text style={[st.title, { color: c.text }, align]}>{x.title}</Text> : null}
        {x.text ? <Text style={[st.text, { color: c.text }, align]} selectable>{x.text}</Text> : null}
        {x.kind === 'challenge' || x.kind === 'exam' ? (
          <View style={[st.result, { backgroundColor: c.chip }]}>
            {x.data?.winners?.slice(0, 3).map((w, i) => (
              <View key={w.uid} style={[row, { alignItems: 'center', gap: 8 }]}>
                <Icon name={i === 0 ? 'crown' : 'medal'} color={i === 0 ? '#d9a92a' : i === 1 ? '#b9bcc4' : '#b87333'} size={16} />
                <Text style={[{ color: w.uid === me ? c.tint : c.text, fontWeight: '700', flex: 1 }, align]}>{w.uid === me ? t('crYou') : w.name || '—'}</Text>
                <Text style={{ color: c.muted, fontSize: 13 }}>{t('crPoints', { n: w.score })}</Text>
              </View>
            ))}
            <Text style={[{ color: c.muted, fontSize: 12.5 }, align]}>{[x.data?.participants != null ? t('crParticipants', { n: x.data.participants }) : null, x.data?.prize ? t('crPrizeFor', { prize: x.data.prize }) : null].filter(Boolean).join(' · ')}</Text>
          </View>
        ) : null}
      </Pressable>
      <View style={[st.reactions, row]}>
        {FEED_REACTIONS.map((r) => {
          const on = mine === r;
          const label = r === 'like' ? t('crLike') : r === 'love' ? t('crLove') : r === 'amen' ? t('crAmen') : t('crPray');
          return (
            <Pressable key={r} onPress={() => void react(r)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[st.reaction, row, { backgroundColor: on ? c.tint : c.chip }]}>
              <Icon name={REACTION_ICON[r]} color={on ? (c.dark ? '#18130e' : '#fff') : c.tint} size={15} />
              <Text style={{ color: on ? (c.dark ? '#18130e' : '#fff') : c.text, fontSize: 12.5, fontWeight: '700' }}>{`${label}${counts[r] ? ` ${counts[r]}` : ''}`}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={[st.foot, row]}>
        <Pressable onPress={() => setShowComments((s) => !s)} style={[row, { alignItems: 'center', gap: 6 }]} accessibilityRole="button">
          <Icon name="comment" color={c.muted} size={16} />
          <Text style={{ color: c.muted, fontSize: 13 }}>{t('crComments', { n: commentCount })}</Text>
        </Pressable>
        <Pressable onPress={share} style={[row, { alignItems: 'center', gap: 6 }]} accessibilityRole="button">
          <Icon name="share" color={c.muted} size={16} />
          <Text style={{ color: c.muted, fontSize: 13 }}>{t('crShare')}</Text>
        </Pressable>
      </View>
      {showComments ? (
        <View style={st.comments}>
          {comments === null ? <ActivityIndicator color={c.tint} /> : comments.filter((cm) => !blocked[cm.data.uid]).map((cm) => (
            <Pressable key={cm.id} onLongPress={cm.data.uid === me || lead ? () => removeComment(cm) : undefined} style={[st.comment, { backgroundColor: c.bg, borderColor: c.border }]}>
              <Text style={[{ color: c.muted, fontSize: 12, fontWeight: '700' }, align]}>{`${cm.data.uid === me ? t('crYou') : cm.data.name || '—'} · ${cm.data.createdAt ? ago(cm.data.createdAt, lang) : ''}`}</Text>
              <Text style={[{ color: c.text, fontSize: 15, lineHeight: 22 }, align]} selectable>{cm.data.text}</Text>
            </Pressable>
          ))}
          <View style={[row, { alignItems: 'flex-end', gap: 8 }]}>
            <TextInput value={text} onChangeText={setText} placeholder={t('crWriteComment')} placeholderTextColor={c.muted} multiline maxLength={1000} style={[st.commentInput, { color: c.text, backgroundColor: c.bg, borderColor: c.border }, align]} />
            <Pressable onPress={() => void comment()} disabled={busy || !text.trim()} accessibilityRole="button" accessibilityLabel={t('send')} style={[st.send, { backgroundColor: text.trim() ? c.tint : c.chip }]}>
              {busy ? <ActivityIndicator color={c.dark ? '#18130e' : '#fff'} /> : <Icon name="send" color={text.trim() ? (c.dark ? '#18130e' : '#fff') : c.muted} size={20} />}
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  pad: { padding: 16, gap: 12, paddingBottom: 60 },
  compose: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 8 },
  input: { fontSize: 16, minHeight: 60, textAlignVertical: 'top' },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  iconWrap: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', marginTop: 8 },
  text: { fontSize: 16, lineHeight: 24, marginTop: 6 },
  result: { borderRadius: 12, padding: 10, gap: 6, marginTop: 8 },
  reactions: { gap: 6, flexWrap: 'wrap' },
  reaction: { alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  foot: { justifyContent: 'space-between', alignItems: 'center' },
  comments: { gap: 8 },
  comment: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 10, gap: 3 },
  commentInput: { flex: 1, borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15, maxHeight: 100 },
  send: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
