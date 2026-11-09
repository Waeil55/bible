// One post with its photos, reactions and comments (Task1 §17): react once, comment and reply (members of its church),
// save, share, report; the author edits or deletes; the church's pastor hides or restores; the owner removes.
import { Text, TextInput } from '@/components/ScaledText';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';

import { Photo, Photos, RoleBadge, VideoThumb, actionSheet, ago, useToken } from '@/components/church/bits';
import { Icon } from '@/components/Icon';
import { Button, Empty, ErrorView, Loading, wide } from '@/components/ui';
import {
  REACTIONS, addComment, comments as loadComments, deleteComment, deletePost, getPost, isOwner, isSaved, moderate, myMembership,
  myReaction, react, save, setPostStatus, type Comment, type Membership, type Post, type Reaction,
} from '@/lib/church';
import { myUid, type Doc } from '@/lib/cloud';
import { CONFIG } from '@/lib/config';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { block, unblock, useApp } from '@/lib/store';

const LABEL: Record<Reaction, 'chAmen' | 'chPray' | 'chHeart' | 'chLike'> = { amen: 'chAmen', pray: 'chPray', heart: 'chHeart', like: 'chLike' };

export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const postId = String(id);
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const session = useApp((s) => s.session);
  const blocked = useApp((s) => s.prefs.blocked);
  const token = useToken();
  const [post, setPost] = useState<Post | null>(null);
  const [m, setM] = useState<Membership | null>(null);
  const [mine, setMine] = useState<Reaction | null>(null);
  const [saved, setSaved] = useState(false);
  const [list, setList] = useState<Doc<Comment>[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Doc<Comment> | null>(null);
  const [sending, setSending] = useState(false);
  const [photo, setPhoto] = useState<number | null>(null);

  const [tick, setTick] = useState(0);
  // Loads again when the post, the reader or `tick` (after an action) changes; only the latest load is kept.
  useEffect(() => {
    let live = true;
    fetchPost(postId).then(
      (r) => {
        if (!live) return;
        setPost(r.post);
        setM(r.membership);
        setMine(r.reaction);
        setSaved(r.saved);
        setList(r.comments);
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
  }, [postId, session?.userId, tick]);
  const load = useCallback(() => setTick((x) => x + 1), []);

  if (loading && !post) return <Loading />;
  if (error || !post) return <ErrorView error={error || new Error(t('chUnavailable'))} onRetry={load} />;

  const uid = myUid();
  const active = m?.status === 'active';
  const pastor = active && m?.role === 'pastor';
  const author = post.authorId === uid;
  if (!author && blocked[post.authorId]) {
    return (
      <View style={[styles.pad, { flex: 1, backgroundColor: c.bg, alignItems: 'center' }]}>
        <Empty text={t('chBlockedPost')} />
        <Button title={t('chUnblock')} kind="soft" onPress={() => unblock(post.authorId)} />
      </View>
    );
  }
  const can = active && (post.visibility !== 'teachers' || m?.role !== 'member');
  const need = () => {
    if (!session) {
      router.push('/login');
      return false;
    }
    if (!can) {
      Alert.alert(post.churchName || '', t('chJoinToComment'));
      return false;
    }
    return true;
  };
  const fail = (e: unknown) => Alert.alert(t('chPost'), e instanceof Error ? e.message : String(e));

  const toggle = async (k: Reaction) => {
    if (!need()) return;
    const next = mine === k ? null : k;
    setMine(next);
    try {
      await react(postId, next);
    } catch (e) {
      setMine(mine);
      fail(e);
    }
  };
  const send = async () => {
    if (!need() || !text.trim()) return;
    setSending(true);
    try {
      await addComment(postId, text, replyTo?.id);
      setText('');
      setReplyTo(null);
      setList(await loadComments(postId));
    } catch (e) {
      fail(e);
    } finally {
      setSending(false);
    }
  };
  const share = () => {
    // Members-only posts are never copied into a public message: only a pointer to the church is shared.
    const church = post.churchName || '';
    const message = post.visibility === 'public' ? `${post.text}${post.verse ? `\n\n${post.verse.text} (${post.verse.ref})` : ''}\n\n— ${church} · Ask Holy Bible\n${CONFIG.siteUrl}` : `${t('chFromChurch', { church })} · Ask Holy Bible\n${CONFIG.siteUrl}`;
    void Share.share({ message }).catch(() => undefined);
  };
  // Blocking hides the person's posts and comments at once; "Block and report" also tells the pastor and the owner.
  const askBlock = (who: string, name: string, target: string) =>
    Alert.alert(t('chBlock', { name }), t('chBlockQ'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('chBlockOnly'), onPress: () => block(who, name) },
      { text: t('chBlockReport'), style: 'destructive', onPress: () => { block(who, name); router.push({ pathname: '/report', params: { target } }); } },
    ]);
  const menu = () => {
    const options: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [];
    options.push({ text: t('chReport'), onPress: () => router.push({ pathname: '/report', params: { target: `posts/${postId}` } }) });
    if (!author) options.push({ text: t('chBlock', { name: post.authorName || t('guest') }), onPress: () => askBlock(post.authorId, post.authorName || '', `posts/${postId}`) });
    if (pastor && post.status === 'visible') options.push({ text: t('chHide'), onPress: () => setPostStatus(postId, 'hidden').then(load, fail) });
    if (pastor && post.status === 'hidden') options.push({ text: t('chRestore'), onPress: () => setPostStatus(postId, 'visible').then(load, fail) });
    if (isOwner()) options.push({ text: t('chRemove'), style: 'destructive', onPress: () => moderate(`posts/${postId}`, 'remove').then(load, fail) });
    if (author || pastor) {
      options.push({
        text: t('delete'), style: 'destructive',
        onPress: () => Alert.alert(t('delete'), t('chDeleteQ'), [{ text: t('cancel'), style: 'cancel' }, { text: t('delete'), style: 'destructive', onPress: () => deletePost(postId).then(() => router.back(), fail) }]),
      });
    }
    options.push({ text: t('cancel'), style: 'cancel' });
    actionSheet(t('chPost'), options);
  };
  const commentMenu = (cm: Doc<Comment>) => {
    const options: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [];
    if (!cm.data.parentId && can) options.push({ text: t('chReply'), onPress: () => setReplyTo(cm) });
    if (cm.data.authorId === uid) options.push({ text: t('delete'), style: 'destructive', onPress: () => deleteComment(postId, cm.id).then(load, fail) });
    else if (pastor) options.push({ text: t('chHide'), onPress: () => moderate(`posts/${postId}/comments/${cm.id}`, 'hide').then(load, fail) });
    else options.push({ text: t('chReport'), onPress: () => router.push({ pathname: '/report', params: { target: `posts/${postId}/comments/${cm.id}` } }) });
    if (cm.data.authorId !== uid) options.push({ text: t('chBlock', { name: cm.data.authorName }), onPress: () => askBlock(cm.data.authorId, cm.data.authorName, `posts/${postId}/comments/${cm.id}`) });
    options.push({ text: t('cancel'), style: 'cancel' });
    actionSheet(cm.data.authorName, options);
  };

  const shown = list.filter((x) => x.data.status === 'visible' && !blocked[x.data.authorId]);
  const top = shown.filter((x) => !x.data.parentId);
  const replies = (pid: string) => shown.filter((x) => x.data.parentId === pid);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={[styles.pad, wide]} keyboardShouldPersistTaps="handled">
        <View style={[styles.head, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <View style={{ flex: 1, alignItems: rtl ? 'flex-end' : 'flex-start' }}>
            <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: 6, alignItems: 'center' }}>
              <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>{post.authorName}</Text>
              <RoleBadge role={post.authorRole} />
            </View>
            <Pressable onPress={() => router.push({ pathname: '/church/[id]', params: { id: post.churchId } })}>
              <Text style={{ color: c.tint, fontSize: 13.5 }}>{[post.churchName, ago(post.createdAt, lang), post.status === 'hidden' ? t('chHidden') : null].filter(Boolean).join(' · ')}</Text>
            </Pressable>
          </View>
          <Pressable onPress={menu} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('more')}>
            <Icon name="more" color={c.muted} size={22} />
          </Pressable>
        </View>
        {post.kind === 'announcement' ? <Text style={[{ color: c.gold, fontWeight: '800' }, align]}>{t('chAnnouncement')}</Text> : null}
        {post.text ? <Text selectable style={[{ color: c.text, fontSize: 17, lineHeight: 27 }, align]}>{post.text}</Text> : null}
        {post.verse ? (
          <View style={[styles.verse, { borderColor: c.gold, backgroundColor: c.chip }]}>
            <Text style={[{ color: c.text, fontSize: 16, lineHeight: 25 }, align]}>{post.verse.text}</Text>
            <Text style={[{ color: c.tint, fontWeight: '700', marginTop: 4 }, align]}>{post.verse.ref}</Text>
          </View>
        ) : null}
        {post.video ? <VideoThumb youtubeId={post.video.youtubeId} title={post.video.title} /> : null}
        {post.attachments?.length ? <Photos list={post.attachments} token={token} onPress={(i) => setPhoto(i)} /> : null}
        {photo !== null && post.attachments?.[photo] ? (
          <Pressable onPress={() => setPhoto(null)} accessibilityRole="button" accessibilityLabel={t('close')}>
            <Photo a={post.attachments[photo]} token={token} full style={{ width: '100%', aspectRatio: (post.attachments[photo].w || 4) / (post.attachments[photo].h || 3), borderRadius: 12 }} />
          </Pressable>
        ) : null}

        <View style={[styles.reacts, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          {REACTIONS.map((k) => (
            <Pressable key={k} onPress={() => void toggle(k)} style={[styles.react, { backgroundColor: mine === k ? c.tint : c.chip }]} accessibilityRole="button" accessibilityState={{ selected: mine === k }}>
              <Text style={{ color: mine === k ? (c.dark ? '#18130e' : '#fff') : c.tint, fontWeight: '700', fontSize: 13 }}>
                {t(LABEL[k])} {post.reactions?.[k] ? post.reactions[k] : ''}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={[styles.reacts, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Button small kind="soft" icon={saved ? 'bookmarkFill' : 'bookmark'} title={saved ? t('chSaved') : t('chSave')} onPress={() => {
            if (!session) return router.push('/login');
            const next = !saved;
            setSaved(next);
            save(postId, post.churchId, next).catch((e) => { setSaved(!next); fail(e); });
          }} />
          <Button small kind="soft" icon="share" title={t('share')} onPress={share} />
        </View>

        <Text style={[styles.section, { color: c.muted }, align]}>{t('chComments', { n: shown.length })}</Text>
        {top.length ? top.map((cm) => (
          <View key={cm.id}>
            <CommentRow cm={cm} onPress={() => commentMenu(cm)} />
            {replies(cm.id).map((r) => <View key={r.id} style={{ [rtl ? 'marginRight' : 'marginLeft']: 22 }}><CommentRow cm={r} onPress={() => commentMenu(r)} /></View>)}
          </View>
        )) : <Empty text={can ? t('chWriteComment') : t('chJoinToComment')} />}
      </ScrollView>
      {can ? (
        <View style={[styles.compose, { backgroundColor: c.card, borderColor: c.border }]}>
          {replyTo ? (
            <Pressable onPress={() => setReplyTo(null)}>
              <Text style={{ color: c.tint, fontSize: 12.5, textAlign: rtl ? 'right' : 'left' }}>{t('chReplyingTo', { name: replyTo.data.authorName })} ✕</Text>
            </Pressable>
          ) : null}
          <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: 8, alignItems: 'flex-end' }}>
            <TextInput value={text} onChangeText={setText} placeholder={t('chWriteComment')} placeholderTextColor={c.muted} multiline maxLength={2000}
              style={[styles.input, { color: c.text, backgroundColor: c.bg, borderColor: c.border, textAlign: rtl ? 'right' : 'left' }]} />
            {sending ? <ActivityIndicator color={c.tint} /> : (
              <Pressable onPress={() => void send()} disabled={!text.trim()} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('chSend')}>
                <Icon name="send" color={text.trim() ? c.tint : c.muted} size={24} />
              </Pressable>
            )}
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

/** The post and, for this reader, their membership in its church, their reaction, whether they saved it, and its comments. */
async function fetchPost(postId: string) {
  const p = await getPost(postId);
  if (!p) throw new Error('This post is no longer available to you.');
  const [membership, reaction, saved, comments] = await Promise.all([myMembership(p.data.churchId), myReaction(postId), isSaved(postId), loadComments(postId).catch(() => [])]);
  return { post: p.data, membership, reaction, saved, comments };
}

function CommentRow({ cm, onPress }: { cm: Doc<Comment>; onPress: () => void }) {
  const c = useTheme();
  const lang = useLang();
  const rtl = lang === 'ar';
  return (
    <Pressable onLongPress={onPress} onPress={onPress} style={[styles.comment, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: 6, alignItems: 'center' }}>
        <Text style={{ color: c.text, fontWeight: '700' }}>{cm.data.authorName}</Text>
        <RoleBadge role={cm.data.authorRole} />
        <Text style={{ color: c.muted, fontSize: 12 }}>{ago(cm.data.createdAt, lang)}</Text>
      </View>
      <Text selectable style={{ color: c.text, fontSize: 15, lineHeight: 22, textAlign: rtl ? 'right' : 'left' }}>{cm.data.text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 16, paddingBottom: 32, gap: 12 },
  head: { alignItems: 'center', gap: 10 },
  verse: { borderLeftWidth: 3, borderRadius: 10, padding: 12 },
  reacts: { flexWrap: 'wrap', gap: 8 },
  react: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  section: { fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 8 },
  comment: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 10, gap: 4, marginBottom: 8 },
  compose: { borderTopWidth: StyleSheet.hairlineWidth, padding: 10, gap: 6 },
  input: { flex: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, maxHeight: 120, fontSize: 15 },
});
