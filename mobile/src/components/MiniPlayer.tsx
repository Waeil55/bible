// The bar above the tabs while a hymn or sermon is playing (or paused): tap it for the full player. Floating (over the
// glass of components/TabBar.tsx) it has no background or edge of its own.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useLang, useT, useTheme } from '../lib/hooks';
import { next, relabel, toggle, usePlayer } from '../lib/player';
import { Icon } from './Icon';
import { MediaArt } from './MediaArt';

export function MiniPlayer({ floating = false }: { floating?: boolean }) {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const album = usePlayer((s) => s.album);
  const track = usePlayer((s) => s.queue[s.index]);
  const playing = usePlayer((s) => s.playing);
  const buffering = usePlayer((s) => s.buffering && s.playing);
  const progress = usePlayer((s) => (s.duration ? Math.min(1, s.position / s.duration) : 0));
  const lang = useLang();
  // titles read in another language (the app's language changed): read them again in this one
  useEffect(() => {
    if (album && album.ui !== lang) void relabel(lang);
  }, [album, lang]);
  if (!album || !track) return null;
  return (
    <View style={floating ? null : [styles.wrap, { backgroundColor: c.card, borderTopColor: c.border }]}>
      <View style={[styles.progress, { width: `${progress * 100}%`, backgroundColor: c.tint, alignSelf: rtl ? 'flex-end' : 'flex-start' }]} />
      <Pressable
        onPress={() => router.push('/player')}
        accessibilityRole="button"
        accessibilityLabel={`${t('nowPlaying')}: ${track.title}`}
        style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <MediaArt id={album.id} size={40} radius={8} />
        <View style={styles.flex}>
          <Text numberOfLines={1} style={[styles.title, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{track.title}</Text>
          <Text numberOfLines={1} style={[styles.sub, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{album.title}</Text>
        </View>
        <Pressable onPress={() => void toggle()} hitSlop={10} style={styles.btn} accessibilityLabel={playing ? t('pause') : t('play')}>
          {buffering ? <ActivityIndicator color={c.tint} /> : <Icon name={playing ? 'pause' : 'play'} color={c.tint} size={26} />}
        </Pressable>
        <Pressable onPress={() => void next()} hitSlop={10} style={styles.btn} accessibilityLabel={t('next')}>
          <Icon name="next" color={c.muted} size={22} />
        </Pressable>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderTopWidth: StyleSheet.hairlineWidth },
  progress: { height: 2 },
  row: { alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 8 },
  flex: { flex: 1 },
  title: { fontSize: 15, fontWeight: '600' },
  sub: { fontSize: 12, marginTop: 1 },
  btn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
