// One album of hymns or sermons: play it all, shuffle it, or start from any track; its source and licence.
import { Text } from '@/components/ScaledText';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';

import { useButtonsRoom } from '@/components/AskFab';
import { Icon } from '@/components/Icon';
import { MediaArt } from '@/components/MediaArt';
import { MiniPlayer } from '@/components/MiniPlayer';
import { Button, ErrorView, Loading, wide } from '@/components/ui';
import { enc, getJSON } from '@/lib/api';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { usePage } from '@/lib/page';
import { clock, playAlbum, usePlayer, type Track } from '@/lib/player';
import type { MediaAlbum } from '@/lib/types';

const recLang = (l: string) => (l === 'cop' ? 'langCop' : l === 'ar' ? 'langAr' : 'langEn') as 'langCop' | 'langAr' | 'langEn';

function shuffled<T>(a: T[]): T[] {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export default function AlbumScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, reload } = useAsync(() => getJSON<MediaAlbum>(`media/${lang}/${enc(id)}.json`), [id, lang]);
  const playingId = usePlayer((s) => (s.album?.id === id ? s.queue[s.index]?.url : null));
  const pageInfo = useMemo(() => (data ? { title: `${data.title} — ${data.by}`, text: data.tracks.map((x) => `${x.n}. ${x.title}`).join('\n') } : null), [data]);
  usePage(pageInfo);
  const room = useButtonsRoom();

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorView error={error || new Error(t('offlineError'))} onRetry={reload} />;
  const album = { id: data.id, title: data.title, by: data.by, lang: data.lang, ui: lang };
  const tracks: Track[] = data.tracks.map((x) => ({ n: x.n, title: x.title, url: x.url, d: x.d, by: x.by }));

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <Stack.Screen options={{ title: data.catTitle }} />
      <FlatList
        data={tracks}
        keyExtractor={(x) => `${x.n}-${x.url}`}
        contentContainerStyle={[styles.pad, wide, { paddingBottom: Math.max(40, room) }]}
        ListHeaderComponent={
          <View style={styles.head}>
            <MediaArt id={data.id} cat={data.cat} size={180} radius={24} />
            <Text style={[styles.title, { color: c.text }]}>{data.title}</Text>
            <Text style={[styles.by, { color: c.muted }]}>
              {[data.by, t(recLang(data.lang)), t('tracks', { n: tracks.length }), data.duration ? clock(data.duration) : ''].filter(Boolean).join(' · ')}
            </Text>
            <View style={[styles.buttons, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <Button title={t('playAll')} icon="play" onPress={() => void playAlbum(album, tracks, 0)} />
              <Button title={t('shuffle')} icon="shuffle" kind="soft" onPress={() => void playAlbum(album, shuffled(tracks), 0)} />
            </View>
          </View>
        }
        renderItem={({ item, index }) => {
          const on = playingId === item.url;
          return (
            <Pressable
              onPress={() => void playAlbum(album, tracks, index)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.row, { flexDirection: rtl ? 'row-reverse' : 'row', backgroundColor: on ? c.chip : 'transparent', opacity: pressed ? 0.7 : 1 }]}>
              {on ? <Icon name="waveform" size={18} color={c.tint} /> : <Text style={[styles.num, { color: c.muted }]}>{item.n}</Text>}
              <View style={styles.flex}>
                <Text numberOfLines={2} style={{ color: on ? c.tint : c.text, fontSize: 16, fontWeight: on ? '700' : '500', textAlign: rtl ? 'right' : 'left' }}>{item.title}</Text>
                {item.by ? <Text style={{ color: c.muted, fontSize: 13, textAlign: rtl ? 'right' : 'left' }}>{item.by}</Text> : null}
              </View>
              {item.d ? <Text style={[styles.dur, { color: c.muted }]}>{clock(item.d)}</Text> : null}
            </Pressable>
          );
        }}
        ListFooterComponent={
          <Pressable onPress={() => data.source.url && void Linking.openURL(data.source.url)} style={styles.credit} accessibilityRole="link">
            <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>{`${t('source')}: ${data.source.name}`}</Text>
            {data.source.licence ? <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>{`${t('licence')}: ${data.source.licence}`}</Text> : null}
          </Pressable>
        }
      />
      <MiniPlayer />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: 16, paddingBottom: 40 },
  head: { alignItems: 'center', gap: 8, marginBottom: 14 },
  title: { fontSize: 24, fontWeight: '800', textAlign: 'center', marginTop: 10 },
  by: { fontSize: 14, textAlign: 'center' },
  buttons: { gap: 10, marginTop: 8 },
  row: { alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 8, borderRadius: 12 },
  num: { width: 22, textAlign: 'center', fontWeight: '700' },
  dur: { fontSize: 12, fontVariant: ['tabular-nums'] },
  credit: { marginTop: 18, gap: 2 },
});
