// Small pieces shared by the church screens: post cards, photos, video tiles, church avatars, role badges.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActionSheetIOS, Alert, Image, Platform, Pressable, StyleSheet, View, type ImageStyle, type StyleProp } from 'react-native';

import { type Attachment, type Church, type Post, type Role, type Video } from '../../lib/church';
import { idToken, mediaSource } from '../../lib/cloud';
import { useLang, useT, useTheme } from '../../lib/hooks';
import { useApp } from '../../lib/store';
import { Icon } from '../Icon';
import { showActionSheet } from '../WebAlerts';

/** The reader's current sign-in token (for photos that are not public), refreshed when the session changes. */
export function useToken(): string | null {
  const session = useApp((s) => s.session);
  const [token, setToken] = useState<string | null>(session?.accessToken ?? null);
  useEffect(() => {
    let live = true;
    idToken().then((t) => live && setToken(t), () => live && setToken(null));
    return () => {
      live = false;
    };
  }, [session]);
  return token;
}

/** "5 min", "3 h", "2 d", then the date. */
export function ago(ms: number, lang: 'ar' | 'en'): string {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  const ar = lang === 'ar';
  if (s < 60) return ar ? 'الآن' : 'now';
  if (s < 3600) return ar ? `${Math.floor(s / 60)} د` : `${Math.floor(s / 60)} min`;
  if (s < 86400) return ar ? `${Math.floor(s / 3600)} س` : `${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return ar ? `${Math.floor(s / 86400)} ي` : `${Math.floor(s / 86400)} d`;
  return new Date(ms).toLocaleDateString(ar ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function RoleBadge({ role }: { role?: Role }) {
  const c = useTheme();
  const t = useT();
  if (!role || role === 'member') return null;
  return (
    <View style={[s.badge, { backgroundColor: c.chip }]}>
      <Text style={[s.badgeText, { color: c.tint }]}>{role === 'pastor' ? t('rolePastor') : t('roleTeacher')}</Text>
    </View>
  );
}

export function ChurchAvatar({ church, size = 48 }: { church: Pick<Church, 'name' | 'logoURL'>; size?: number }) {
  const c = useTheme();
  if (church.logoURL) return <Image source={{ uri: church.logoURL }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.chip }} accessibilityIgnoresInvertColors />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.chip, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="church" color={c.tint} size={size * 0.5} />
    </View>
  );
}

/** One stored photo (thumbnail unless `full`); placeholders while the backend prepares it. */
export function Photo({ a, token, full, style }: { a: Attachment; token: string | null; full?: boolean; style?: StyleProp<ImageStyle> }) {
  const c = useTheme();
  const t = useT();
  const path = full ? a.path : a.thumb || a.path;
  if (a.status === 'ready' && path) {
    return <Image source={mediaSource(path, token)} style={[{ backgroundColor: c.chip }, style]} resizeMode="cover" accessibilityIgnoresInvertColors />;
  }
  const label = a.status === 'pending' ? t('chPhotoProcessing') : a.status === 'review' ? t('chPhotoReview') : t('chPhotoBlocked');
  return (
    <View style={[{ backgroundColor: c.chip, alignItems: 'center', justifyContent: 'center', padding: 8 }, style]}>
      <Icon name="photo" color={c.muted} size={22} />
      <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center', marginTop: 4 }}>{label}</Text>
    </View>
  );
}

/** The photos of a post: one wide picture, or a grid of squares. */
export function Photos({ list, token, onPress }: { list: Attachment[]; token: string | null; onPress?: (i: number) => void }) {
  const shown = list.filter((a) => a.status !== 'failed');
  if (!shown.length) return null;
  if (shown.length === 1) {
    const a = shown[0];
    const ratio = a.w && a.h ? Math.max(0.6, Math.min(1.8, a.w / a.h)) : 1.5;
    return (
      <Pressable onPress={() => onPress?.(0)} disabled={!onPress}>
        <Photo a={a} token={token} style={[s.photo, { aspectRatio: ratio }]} />
      </Pressable>
    );
  }
  return (
    <View style={s.grid}>
      {shown.map((a, i) => (
        <Pressable key={a.name} onPress={() => onPress?.(i)} disabled={!onPress} style={s.cell}>
          <Photo a={a} token={token} style={s.square} />
        </Pressable>
      ))}
    </View>
  );
}

export function VideoThumb({ youtubeId, title, live, onPress }: { youtubeId: string; title?: string; live?: boolean; onPress?: () => void }) {
  const c = useTheme();
  const t = useT();
  return (
    <Pressable onPress={onPress ?? (() => router.push({ pathname: '/video', params: { id: youtubeId, title: title || '' } }))} accessibilityRole="button" accessibilityLabel={title || t('chWatch')}>
      <View>
        <Image source={{ uri: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` }} style={[s.photo, { aspectRatio: 16 / 9, backgroundColor: c.chip }]} accessibilityIgnoresInvertColors />
        <View style={s.play}>
          <Icon name="play" color="#fff" size={28} />
        </View>
        {live ? (
          <View style={s.liveTag}>
            <Text style={s.liveText}>{t('chLiveNow')}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

export function VideoTile({ v, showChurch }: { v: Video; showChurch?: boolean }) {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  return (
    <View style={[s.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <VideoThumb youtubeId={v.videoId} title={v.title} live={v.liveStatus === 'live'} />
      <Text style={[s.title, { color: c.text, textAlign: rtl ? 'right' : 'left' }]} numberOfLines={2}>{v.title}</Text>
      <Text style={{ color: c.muted, fontSize: 13, textAlign: rtl ? 'right' : 'left' }}>
        {[showChurch ? v.churchName : null, v.liveStatus === 'upcoming' ? t('chUpcoming') : ago(v.publishedAt, lang)].filter(Boolean).join(' · ')}
      </Text>
    </View>
  );
}

const total = (p: Post) => p.reactionCount || 0;

/** A post in a feed; tapping it opens the post with its comments. Posts by someone the reader blocked are left out. */
export function PostCard({ id, post, token, showChurch }: { id: string; post: Post; token: string | null; showChurch?: boolean }) {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const blocked = useApp((st) => !!st.prefs.blocked[post.authorId]);
  const rtl = lang === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const open = () => router.push({ pathname: '/post/[id]', params: { id: id } });
  if (blocked) return null;
  return (
    <Pressable onPress={open} style={({ pressed }) => [s.card, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.85 : 1 }]} accessibilityRole="button">
      <View style={[s.head, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <View style={{ flex: 1, alignItems: rtl ? 'flex-end' : 'flex-start' }}>
          <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[s.author, { color: c.text }]} numberOfLines={1}>{post.authorName || t('guest')}</Text>
            <RoleBadge role={post.authorRole} />
          </View>
          <Text style={[{ color: c.muted, fontSize: 12.5 }, align]} numberOfLines={1}>
            {[showChurch && post.churchName ? post.churchName : null, ago(post.createdAt, lang),
              post.visibility === 'members' ? t('chVisMembers') : post.visibility === 'teachers' ? t('chVisTeachers') : null,
              post.status === 'hidden' ? t('chHidden') : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {post.kind === 'announcement' ? <Icon name="flame" color={c.gold} size={18} /> : null}
      </View>
      {post.kind === 'announcement' ? <Text style={[s.kind, { color: c.gold }, align]}>{t('chAnnouncement')}</Text> : null}
      {post.text ? <Text style={[s.text, { color: c.text }, align]} numberOfLines={8}>{post.text}</Text> : null}
      {post.verse ? (
        <View style={[s.verse, { borderColor: c.gold, backgroundColor: c.chip }]}>
          <Text style={[{ color: c.text, fontSize: 15, lineHeight: 23 }, align]}>{post.verse.text}</Text>
          <Text style={[{ color: c.tint, fontWeight: '700', marginTop: 4 }, align]}>{post.verse.ref}</Text>
        </View>
      ) : null}
      {post.video ? <VideoThumb youtubeId={post.video.youtubeId} title={post.video.title} /> : null}
      {post.attachments?.length ? <Photos list={post.attachments} token={token} onPress={open} /> : null}
      <View style={[s.foot, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Icon name="heart" color={c.muted} size={16} />
        <Text style={{ color: c.muted, fontSize: 13 }}>{total(post)}</Text>
        <Icon name="comment" color={c.muted} size={16} />
        <Text style={{ color: c.muted, fontSize: 13 }}>{t('chComments', { n: post.commentCount || 0 })}</Text>
      </View>
    </Pressable>
  );
}

export const s = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10, marginBottom: 12, overflow: 'hidden' },
  head: { alignItems: 'center', gap: 10 },
  author: { fontSize: 15.5, fontWeight: '700', flexShrink: 1 },
  badge: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  badgeText: { fontSize: 11.5, fontWeight: '700' },
  kind: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  text: { fontSize: 16, lineHeight: 25 },
  verse: { borderLeftWidth: 3, borderRadius: 10, padding: 12 },
  photo: { width: '100%', borderRadius: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: { width: '48.5%' },
  square: { width: '100%', aspectRatio: 1, borderRadius: 10 },
  play: { position: 'absolute', top: '50%', left: '50%', marginTop: -26, marginLeft: -26, width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  liveTag: { position: 'absolute', top: 10, left: 10, backgroundColor: '#d62d20', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  liveText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  title: { fontSize: 15.5, fontWeight: '700' },
  foot: { alignItems: 'center', gap: 6 },
});

export interface SheetOption {
  text: string;
  style?: 'destructive' | 'cancel';
  onPress?: () => void;
}
/**
 * A short menu of actions: the native action sheet on iOS (and the same on the web); on Android (whose alerts hold three buttons) two actions
 * at a time with "…" for the rest. The last option should be the cancel one.
 */
export function actionSheet(title: string, options: SheetOption[], moreLabel = '…') {
  const cancel = options.find((o) => o.style === 'cancel') || { text: '✕', style: 'cancel' as const };
  const acts = options.filter((o) => o.style !== 'cancel');
  if (Platform.OS === 'ios' || Platform.OS === 'web') {
    // the iPhone's action sheet (on the web: components/WebAlerts.tsx)
    (Platform.OS === 'ios' ? ActionSheetIOS.showActionSheetWithOptions : showActionSheet)(
      { title, options: [...acts.map((o) => o.text), cancel.text], cancelButtonIndex: acts.length, destructiveButtonIndex: acts.map((o, i) => (o.style === 'destructive' ? i : -1)).filter((i) => i >= 0) },
      (i) => acts[i]?.onPress?.(),
    );
    return;
  }
  const page = (from: number) => {
    const slice = acts.slice(from, from + 2);
    const rest = from + 2 < acts.length;
    Alert.alert(title, undefined, [
      ...slice.map((o) => ({ text: o.text, style: o.style, onPress: o.onPress })),
      rest ? { text: moreLabel, onPress: () => page(from + 2) } : { text: cancel.text, style: 'cancel' as const },
    ]);
  };
  page(0);
}
