// The full player: the track, a seek bar, ±15 s, previous / play / next, speed, a sleep timer and what comes next.
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { MediaArt } from '@/components/MediaArt';
import { Chip, Empty, wide } from '@/components/ui';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { clock, next, PLAYBACK_RATES, playAlbum, previous, seek, setRate, setSleep, skip, toggle, usePlayer } from '@/lib/player';

export default function PlayerScreen() {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const s = usePlayer((x) => x);
  const [width, setWidth] = useState(1);
  const track = s.queue[s.index];
  if (!s.album || !track) return <View style={[styles.flex, { backgroundColor: c.bg }]}><Empty text={t('media')} /></View>;
  const pos = Math.min(s.position, s.duration || s.position);
  const pct = s.duration ? pos / s.duration : 0;
  const onBar = (x: number) => s.duration && void seek(((rtl ? width - x : x) / width) * s.duration);


  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.pad, wide]}>
      <View style={styles.center}>
        <MediaArt id={s.album.id} size={240} radius={28} />
        <Text style={[styles.title, { color: c.text }]} numberOfLines={3}>{track.title}</Text>
        <Text style={[styles.album, { color: c.muted }]} numberOfLines={2}>{[s.album.title, track.by || s.album.by].filter(Boolean).join(' · ')}</Text>
      </View>

      <Pressable
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width || 1)}
        onPress={(e) => onBar(e.nativeEvent.locationX)}
        accessibilityRole="adjustable"
        accessibilityLabel={`${clock(pos)} / ${clock(s.duration)}`}
        style={styles.barHit}>
        <View style={[styles.bar, { backgroundColor: c.chip }]}>
          <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: c.tint, alignSelf: rtl ? 'flex-end' : 'flex-start' }]} />
        </View>
      </Pressable>
      <View style={[styles.times, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Text style={[styles.time, { color: c.muted }]}>{clock(pos)}</Text>
        <Text style={[styles.time, { color: c.muted }]}>{s.duration ? `-${clock(s.duration - pos)}` : ''}</Text>
      </View>
      {s.error ? <Text style={[styles.err]}>{t('cantPlay')}</Text> : null}

      <View style={[styles.controls, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Btn icon="back15" size={26} onPress={() => void skip(-15)} label="-15" />
        <Btn icon={rtl ? 'next' : 'previous'} size={30} onPress={() => void previous()} label={t('prev')} />
        <Btn icon={s.playing ? 'pause' : 'play'} size={34} onPress={() => void toggle()} label={s.playing ? t('pause') : t('play')} big busy={s.buffering && s.playing} />
        <Btn icon={rtl ? 'previous' : 'next'} size={30} onPress={() => void next()} label={t('next')} />
        <Btn icon="forward15" size={26} onPress={() => void skip(15)} label="+15" />
      </View>

      <Section icon="speed" title={t('speed')} rtl={rtl}>
        {PLAYBACK_RATES.map((r) => <Chip key={r} label={`${r}×`} active={s.rate === r} onPress={() => setRate(r)} />)}
      </Section>
      <Section icon="timer" title={t('sleepTimer')} rtl={rtl}>
        <Chip label={t('sleepOff')} active={s.sleep.kind === 'off'} onPress={() => setSleep({ kind: 'off' })} />
        {[15, 30, 60].map((m) => {
          const on = s.sleep.kind === 'at' && s.sleep.minutes === m;
          return <Chip key={m} label={t('minutesN', { n: on ? s.sleepLeft : m })} active={on} onPress={() => setSleep({ kind: 'minutes', minutes: m })} />;
        })}
        <Chip label={t('sleepEnd')} active={s.sleep.kind === 'end'} onPress={() => setSleep({ kind: 'end' })} />
      </Section>

      {s.queue.length > 1 ? (
        <View style={styles.queue}>
          <Text style={[styles.qHead, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('upNext')}</Text>
          {s.queue.map((q, i) => (
            <Pressable
              key={`${q.n}-${q.url}`}
              onPress={() => s.album && void playAlbum(s.album, s.queue, i)}
              style={[styles.qRow, { flexDirection: rtl ? 'row-reverse' : 'row', backgroundColor: i === s.index ? c.chip : 'transparent' }]}>
              <Text style={[styles.qNum, { color: i === s.index ? c.tint : c.muted }]}>{i === s.index ? '♪' : q.n}</Text>
              <Text numberOfLines={1} style={[styles.flex, { color: c.text, textAlign: rtl ? 'right' : 'left', fontWeight: i === s.index ? '700' : '400' }]}>{q.title}</Text>
              {q.d ? <Text style={[styles.time, { color: c.muted }]}>{clock(q.d)}</Text> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
      <Pressable onPress={() => s.album && router.push({ pathname: '/media/[id]', params: { id: s.album.id } })} style={styles.albumLink}>
        <Text style={{ color: c.tint, fontWeight: '600' }}>{s.album.title}</Text>
      </Pressable>
    </ScrollView>
  );
}

function Btn({ icon, size, onPress, label, big, busy }: { icon: IconName; size: number; onPress: () => void; label: string; big?: boolean; busy?: boolean }) {
  const c = useTheme();
  const on = c.dark ? '#18130e' : '#fff';
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [big ? [styles.big, { backgroundColor: c.tint }] : styles.small, { opacity: pressed ? 0.7 : 1 }]}>
      {busy ? <ActivityIndicator color={on} /> : <Icon name={icon} size={size} color={big ? on : c.text} />}
    </Pressable>
  );
}

function Section({ icon, title, rtl, children }: { icon: IconName; title: string; rtl: boolean; children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={styles.section}>
      <View style={[styles.sHead, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Icon name={icon} size={16} color={c.muted} />
        <Text style={{ color: c.muted, fontWeight: '700', fontSize: 13 }}>{title}</Text>
      </View>
      <View style={[styles.chips, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: 22, paddingBottom: 60 },
  center: { alignItems: 'center', gap: 8 },
  title: { fontSize: 22, fontWeight: '800', textAlign: 'center', marginTop: 18 },
  album: { fontSize: 15, textAlign: 'center' },
  barHit: { paddingVertical: 14, marginTop: 18 },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  times: { justifyContent: 'space-between' },
  time: { fontSize: 12, fontVariant: ['tabular-nums'] },
  err: { color: '#c0392b', textAlign: 'center', marginTop: 8 },
  controls: { alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 10 },
  big: { width: 74, height: 74, borderRadius: 37, alignItems: 'center', justifyContent: 'center' },
  small: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  section: { marginTop: 16, gap: 8 },
  sHead: { alignItems: 'center', gap: 6 },
  chips: { flexWrap: 'wrap', gap: 8 },
  queue: { marginTop: 22 },
  qHead: { fontSize: 13, fontWeight: '800', marginBottom: 6 },
  qRow: { alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 10 },
  qNum: { width: 26, textAlign: 'center', fontWeight: '700' },
  albumLink: { alignItems: 'center', marginTop: 18 },
});
