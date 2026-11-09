// The bar above the tabs while anything plays (or is paused) in the one player (lib/player.ts): a chapter, an Agpeya
// hour, a hymn or sermon, a text read aloud. Tap it for the full player. Floating (over the
// glass of components/TabBar.tsx) it has no background or edge of its own, and it can be put away: its ⌄ button (or its
// handle, or swiping the bar down) makes it a small bubble (MiniBubble: the album's art and play / pause, tap the art to bring
// the bar back), and its X closes it (paused and hidden; "Carry on listening" stays on Today and Listen).
import { Text } from '@/components/ScaledText';
import { router, usePathname, useSegments } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { ActivityIndicator, LayoutAnimation, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLang, useT, useTheme } from '../lib/hooks';
import { closePlayer, expandPlayer, minimizePlayer, next, relabel, toggle, usePlayer } from '../lib/player';
import { ASK_BUTTON } from '../lib/tabBar';
import { Icon } from './Icon';
import { MediaArt } from './MediaArt';

const smoothly = () => LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

/** The bar docked at the foot of a page (the album page), above the home indicator: its edge, progress line and row. */
export const DOCKED_HEIGHT = 59;

export function MiniPlayer({ floating = false }: { floating?: boolean }) {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const insets = useSafeAreaInsets();
  const album = usePlayer((s) => s.album);
  const track = usePlayer((s) => s.queue[s.index]);
  const playing = usePlayer((s) => s.want);
  const buffering = usePlayer((s) => s.want && (s.buffering || !s.playing));
  const progress = usePlayer((s) => (s.duration ? Math.min(1, s.position / s.duration) : 0));
  const error = usePlayer((s) => s.error);
  const lang = useLang();
  // titles read in another language (the app's language changed): read them again in this one
  useEffect(() => {
    if (album && album.ui !== lang) void relabel(lang);
  }, [album, lang]);
  // swiping the floating bar down makes it small
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => g.dy > 12 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
        onPanResponderRelease: (_e, g) => {
          if (g.dy > 28) {
            smoothly();
            minimizePlayer();
          }
        },
      }),
    [],
  );
  if (!album || !track) return null;
  return (
    <View style={floating ? null : [styles.wrap, { backgroundColor: c.card, borderTopColor: c.border, paddingBottom: insets.bottom }]} {...(floating ? swipe.panHandlers : {})}>
      {floating ? (
        <Pressable
          onPress={() => {
            smoothly();
            minimizePlayer();
          }}
          hitSlop={{ top: 6, bottom: 4, left: 30, right: 30 }}
          accessibilityRole="button"
          accessibilityLabel={t('minimizePlayer')}
          style={styles.handleHit}>
          <View style={[styles.handle, { backgroundColor: c.muted }]} />
        </Pressable>
      ) : null}
      <View style={[styles.progress, { width: `${progress * 100}%`, backgroundColor: c.tint, alignSelf: rtl ? 'flex-end' : 'flex-start' }]} />
      {/* The buttons sit beside the part that opens the player, not inside it: a button can't hold a button. */}
      <View style={[styles.row, floating && styles.rowFloating, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Pressable
          onPress={() => router.push('/player')}
          accessibilityRole="button"
          accessibilityLabel={`${t('nowPlaying')}: ${track.title}`}
          style={[styles.open, floating && styles.openFloating, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <MediaArt id={album.id} size={40} radius={8} />
          <View style={styles.flex}>
            <Text numberOfLines={1} style={[styles.title, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{track.title}</Text>
            <Text numberOfLines={1} style={[styles.sub, { color: error ? '#c0392b' : c.muted, textAlign: rtl ? 'right' : 'left' }]}>{error === 'none' ? t('plNoRecording') : error ? t('cantPlay') : track.by || album.title}</Text>
          </View>
        </Pressable>
        <Pressable onPress={() => void toggle()} hitSlop={10} style={styles.btn} accessibilityRole="button" accessibilityLabel={playing ? t('pause') : t('play')}>
          {buffering ? <ActivityIndicator color={c.tint} /> : <Icon name={playing ? 'pause' : 'play'} color={c.tint} size={26} />}
        </Pressable>
        {floating ? (
          // floating: make it small (the next track is in the full player)
          <Pressable
            onPress={() => {
              smoothly();
              minimizePlayer();
            }}
            hitSlop={10}
            style={styles.btn}
            accessibilityRole="button"
            accessibilityLabel={t('minimizePlayer')}>
            <Icon name="down" color={c.muted} size={22} />
          </Pressable>
        ) : (
          <Pressable onPress={() => void next()} hitSlop={10} style={styles.btn} accessibilityRole="button" accessibilityLabel={t('next')}>
            <Icon name="next" color={c.muted} size={22} />
          </Pressable>
        )}
        {floating ? (
          <Pressable
            onPress={() => {
              smoothly();
              closePlayer();
            }}
            hitSlop={10}
            style={styles.btn}
            accessibilityRole="button"
            accessibilityLabel={t('closePlayer')}>
            <Icon name="close" color={c.muted} size={18} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** The mini player made small: the album's art (tap it for the bar again) and play / pause. */
export function MiniBubble() {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const album = usePlayer((s) => s.album);
  const playing = usePlayer((s) => s.want);
  const buffering = usePlayer((s) => s.want && (s.buffering || !s.playing));
  if (!album) return null;
  return (
    <View style={[styles.bubble, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <Pressable
        onPress={() => {
          smoothly();
          expandPlayer();
        }}
        accessibilityRole="button"
        accessibilityLabel={t('expandPlayer')}>
        <MediaArt id={album.id} size={38} radius={19} />
      </Pressable>
      <Pressable onPress={() => void toggle()} hitSlop={8} style={styles.bubbleBtn} accessibilityLabel={playing ? t('pause') : t('play')}>
        {buffering ? <ActivityIndicator color={c.tint} /> : <Icon name={playing ? 'pause' : 'play'} color={c.tint} size={22} />}
      </Pressable>
    </View>
  );
}

// pages with a player of their own on screen, or where a pill would be in the way
const NO_PILL = ['/player', '/media/', '/helper', '/login', '/share', '/compose', '/video'];

/**
 * On the pages that are not tabs (an explanation, a book, the Agpeya, the readings): what plays as a small pill at the
 * foot on the side away from the Ask button, the same height as that button (the room pages leave for it), with
 * play / pause and X; tap it for the full player. The tabs have the bar above the tab bar instead.
 */
export function PagePlayer() {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const tab = (useSegments() as string[])[0] === '(tabs)';
  const album = usePlayer((s) => s.album);
  const track = usePlayer((s) => s.queue[s.index]);
  const mini = usePlayer((s) => s.mini);
  const playing = usePlayer((s) => s.want);
  const buffering = usePlayer((s) => s.want && (s.buffering || !s.playing));
  const progress = usePlayer((s) => (s.duration ? Math.min(1, s.position / s.duration) : 0));
  if (tab || !album || !track || mini === 'hidden' || NO_PILL.some((p) => pathname.startsWith(p))) return null;
  return (
    <View style={[styles.pill, rtl ? { right: 16 } : { left: 16 }, { bottom: insets.bottom + 16, backgroundColor: c.card, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <View style={[styles.pillProgress, { width: `${progress * 100}%`, backgroundColor: c.tint, alignSelf: rtl ? 'flex-end' : 'flex-start' }]} />
      <Pressable onPress={() => router.push('/player')} accessibilityRole="button" accessibilityLabel={`${t('nowPlaying')}: ${track.title}`} style={[styles.pillOpen, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <MediaArt id={album.id} size={34} radius={17} />
        <Text numberOfLines={1} style={[styles.pillTitle, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{track.title}</Text>
      </Pressable>
      <Pressable onPress={() => void toggle()} hitSlop={8} style={styles.bubbleBtn} accessibilityRole="button" accessibilityLabel={playing ? t('pause') : t('play')}>
        {buffering ? <ActivityIndicator color={c.tint} /> : <Icon name={playing ? 'pause' : 'play'} color={c.tint} size={22} />}
      </Pressable>
      <Pressable onPress={() => closePlayer()} hitSlop={8} style={styles.pillX} accessibilityRole="button" accessibilityLabel={t('closePlayer')}>
        <Icon name="close" color={c.muted} size={16} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute', height: ASK_BUTTON, maxWidth: 260, borderRadius: ASK_BUTTON / 2, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden',
    alignItems: 'center', paddingHorizontal: 10, gap: 4, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 5,
  },
  pillProgress: { position: 'absolute', bottom: 0, height: 2, left: 0 },
  pillOpen: { flexShrink: 1, alignItems: 'center', gap: 8 },
  pillTitle: { flexShrink: 1, fontSize: 14, fontWeight: '600' },
  pillX: { width: 26, height: 36, alignItems: 'center', justifyContent: 'center' },

  wrap: { borderTopWidth: StyleSheet.hairlineWidth },
  progress: { height: 2 },
  row: { alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 8 },
  rowFloating: { paddingTop: 2, gap: 10 },
  open: { flex: 1, minWidth: 0, alignItems: 'center', gap: 12 },
  openFloating: { gap: 10 },
  handleHit: { alignSelf: 'center', paddingTop: 5, paddingBottom: 3, paddingHorizontal: 18 },
  handle: { width: 34, height: 4, borderRadius: 2, opacity: 0.45 },
  flex: { flex: 1 },
  title: { fontSize: 15, fontWeight: '600' },
  sub: { fontSize: 12, marginTop: 1 },
  btn: { width: 34, height: 36, alignItems: 'center', justifyContent: 'center' },
  bubble: { alignItems: 'center', gap: 6, padding: 6 },
  bubbleBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
