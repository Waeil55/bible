// Listen: the Coptic Church's hymns and sermons of her Fathers (only recordings the sites offer for free listening,
// men's voices), by category, with "carry on listening" at the top.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { MediaArt } from '@/components/MediaArt';
import { Chip, ChipRow, ErrorView, Loading } from '@/components/ui';
import { getJSON } from '@/lib/api';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { useTabBarSpace } from '@/lib/tabBar';
import { clock, toggle, usePlayer } from '@/lib/player';
import type { MediaAlbumInfo, MediaIndex } from '@/lib/types';

export default function ListenScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const insets = useSafeAreaInsets();
  // room at the foot for the floating tab bar
  const tabSpace = useTabBarSpace(true);
  const { width } = useWindowDimensions();
  const [cat, setCat] = useState<string | null>(null);
  const { data, error, loading, reload } = useAsync(() => getJSON<MediaIndex>(`media/${lang}.json`), [lang]);
  const album = usePlayer((s) => s.album);
  const track = usePlayer((s) => s.queue[s.index]);
  const playing = usePlayer((s) => s.playing);
  const cols = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const gap = 14;
  const cell = Math.floor((Math.min(width, 1100) - 32 - gap * (cols - 1)) / cols);
  const albums = useMemo(() => {
    if (!data) return [] as (MediaAlbumInfo & { cat: string })[];
    return data.categories.filter((k) => !cat || k.id === cat).flatMap((k) => k.albums.map((a) => ({ ...a, cat: k.id })));
  }, [data, cat]);

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorView error={error || new Error(t('offlineError'))} onRetry={reload} />;

  return (
    <FlatList
      key={cols}
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.pad, { paddingTop: insets.top + 12, paddingBottom: tabSpace, alignSelf: 'center', width: Math.min(width, 1100) }]}
      data={albums}
      numColumns={cols}
      columnWrapperStyle={cols > 1 ? { gap, flexDirection: rtl ? 'row-reverse' : 'row' } : undefined}
      keyExtractor={(a) => a.id}
      ListHeaderComponent={
        <View style={styles.headWrap}>
          <Text style={[styles.h1, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{t('media')}</Text>
          <Text style={[styles.sub, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('mediaSub')}</Text>
          {album && track ? (
            <View style={[styles.resume, { backgroundColor: c.card, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <Pressable
                onPress={() => router.push('/player')}
                accessibilityRole="button"
                accessibilityLabel={`${playing ? t('nowPlaying') : t('carryOn')}: ${track.title}`}
                style={[styles.resumeOpen, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <MediaArt id={album.id} size={56} radius={12} />
                <View style={styles.flex}>
                  <Text style={{ color: c.tint, fontSize: 12, fontWeight: '800', textAlign: rtl ? 'right' : 'left' }}>{playing ? t('nowPlaying') : t('carryOn')}</Text>
                  <Text numberOfLines={1} style={{ color: c.text, fontSize: 16, fontWeight: '700', textAlign: rtl ? 'right' : 'left' }}>{track.title}</Text>
                  <Text numberOfLines={1} style={{ color: c.muted, fontSize: 13, textAlign: rtl ? 'right' : 'left' }}>{album.title}</Text>
                </View>
              </Pressable>
              <Pressable onPress={() => void toggle()} hitSlop={10} accessibilityRole="button" accessibilityLabel={playing ? t('pause') : t('play')}>
                <Icon name={playing ? 'pause' : 'play'} size={30} color={c.tint} />
              </Pressable>
            </View>
          ) : null}
          <ChipRow style={styles.chips}>
            <Chip label={t('all')} active={!cat} onPress={() => setCat(null)} />
            {data.categories.map((k) => <Chip key={k.id} label={k.title} active={cat === k.id} onPress={() => setCat(k.id)} />)}
          </ChipRow>
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          onPress={() => router.push({ pathname: '/media/[id]', params: { id: item.id } })}
          accessibilityRole="button"
          accessibilityLabel={`${item.title}, ${item.by}`}
          style={({ pressed }) => [{ width: cell, marginBottom: 18, opacity: pressed ? 0.75 : 1 }]}>
          <MediaArt id={item.id} cat={item.cat} size={cell} radius={18} />
          <Text numberOfLines={2} style={[styles.aTitle, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{item.title}</Text>
          <Text numberOfLines={1} style={[styles.aBy, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{item.by}</Text>
          <Text style={[styles.aBy, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{[t('tracks', { n: item.count }), item.duration ? clock(item.duration) : ''].filter(Boolean).join(' · ')}</Text>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { paddingHorizontal: 16, paddingBottom: 30 },
  headWrap: { gap: 10, marginBottom: 14 },
  h1: { fontSize: 32, fontWeight: '800' },
  sub: { fontSize: 15, lineHeight: 21 },
  resume: { alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  resumeOpen: { flex: 1, minWidth: 0, alignItems: 'center', gap: 12 },
  chips: { gap: 8, paddingVertical: 4 },
  aTitle: { fontSize: 15, fontWeight: '700', marginTop: 8 },
  aBy: { fontSize: 12, marginTop: 2 },
});
