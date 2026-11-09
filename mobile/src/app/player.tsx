// The full player, the same for everything that plays (lib/player.ts): what it is, a seek bar that can be tapped or
// dragged, ±15 s, previous / play / next, speed, a sleep timer and what comes next. A chapter shows the verse being
// read (and goes verse by verse), a text read aloud shows the sentence being read (and goes sentence by sentence) and
// whose voice reads it; a recording that would not play says so, with Retry.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, PanResponder, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { MediaArt } from '@/components/MediaArt';
import { Chip, Empty, wide } from '@/components/ui';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { clock, next, PLAYBACK_RATES, placeNow, playAlbum, previous, retry, seek, setRate, setSleep, skip, stepVerse, toggle, usePlayer } from '@/lib/player';
import { openPassage } from '@/lib/refs';

export default function PlayerScreen() {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const s = usePlayer((x) => x);
  const [width, setWidth] = useState(1);
  // while a finger drags the bar: where it would go (the time shown), sought when the finger lifts
  const [drag, setDrag] = useState<number | null>(null);
  const duration = s.duration;
  const bar = useMemo(() => {
    const frac = (x: number) => {
      const f = Math.max(0, Math.min(1, x / Math.max(1, width)));
      return rtl ? 1 - f : f;
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => setDrag(frac(e.nativeEvent.locationX)),
      onPanResponderMove: (e) => setDrag(frac(e.nativeEvent.locationX)),
      onPanResponderRelease: (e) => {
        const f = frac(e.nativeEvent.locationX);
        setDrag(null);
        if (duration) void seek(f * duration);
      },
      onPanResponderTerminate: () => setDrag(null),
    });
  }, [width, rtl, duration]);

  const track = s.queue[s.index];
  if (!s.album || !track) return <View style={[styles.flex, { backgroundColor: c.bg }]}><Empty text={t('nowPlaying')} /></View>;
  const kind = track.kind || 'media';
  const speech = kind === 'speech';
  const pos = drag !== null ? drag * s.duration : Math.min(s.position, s.duration || s.position);
  const pct = s.duration ? pos / s.duration : 0;
  const verse = kind === 'bible' ? placeNow(s).verse : 0;
  const busy = s.want && (s.buffering || !s.playing);
  const sentence = speech ? track.say?.[s.piece] : '';
  const sub = [s.album.title, track.by].filter(Boolean).join(' · ');

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.pad, wide]}>
      <View style={styles.center}>
        <MediaArt id={s.album.id} size={speech ? 140 : 220} radius={28} />
        <Text style={[styles.title, { color: c.text }]} numberOfLines={3}>{track.title}</Text>
        <Text style={[styles.album, { color: c.muted }]} numberOfLines={2}>{sub}</Text>
        {verse ? <Text style={[styles.verse, { color: c.tint }]}>{t('plVerseN', { n: verse })}</Text> : null}
        {speech && s.voice ? <Text style={[styles.voice, { color: c.muted }]}>{s.voice === 'human' ? t('plHumanVoice') : t('plPhoneVoice')}</Text> : null}
      </View>

      {sentence ? (
        <View style={[styles.sentence, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text style={{ color: c.text, fontSize: 18, lineHeight: 30, textAlign: rtl || /[؀-ۿ]/.test(sentence) ? 'right' : 'left', writingDirection: /[؀-ۿ]/.test(sentence) ? 'rtl' : 'ltr' }}>{sentence}</Text>
        </View>
      ) : null}

      <View
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width || 1)}
        {...bar.panHandlers}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`${clock(pos)} / ${clock(s.duration)}`}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => void skip(e.nativeEvent.actionName === 'increment' ? 15 : -15)}
        style={styles.barHit}>
        <View pointerEvents="none" style={[styles.bar, { backgroundColor: c.chip }]}>
          <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: c.tint, alignSelf: rtl ? 'flex-end' : 'flex-start' }]} />
        </View>
        <View pointerEvents="none" style={[styles.knob, { backgroundColor: c.tint, [rtl ? 'right' : 'left']: `${pct * 100}%`, transform: [{ scale: drag !== null ? 1.4 : 1 }] }]} />
      </View>
      <View style={[styles.times, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Text style={[styles.time, { color: c.muted }]}>{speech && track.say ? t('plSentenceN', { i: s.piece + 1, n: track.say.length }) : clock(pos)}</Text>
        <Text style={[styles.time, { color: c.muted }]}>{s.duration ? `${speech ? '≈ ' : ''}-${clock(s.duration - pos)}` : ''}</Text>
      </View>

      {s.error ? (
        <View style={styles.errBox}>
          <Text style={styles.err}>{s.error === 'none' ? t('plNoRecording') : t('cantPlay')}</Text>
          {s.error === 'cant' ? (
            <Pressable onPress={() => void retry()} style={[styles.retry, { borderColor: c.tint }]} accessibilityRole="button">
              <Icon name="sync" color={c.tint} size={16} />
              <Text style={{ color: c.tint, fontWeight: '700' }}>{t('retry')}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={[styles.controls, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Btn icon="back15" size={26} onPress={() => void skip(-15)} label="-15" />
        <Btn icon={rtl ? 'next' : 'previous'} size={30} onPress={() => void previous()} label={speech ? t('plPrevSentence') : t('prev')} />
        <Btn icon={s.want ? 'pause' : 'play'} size={34} onPress={() => void toggle()} label={s.want ? t('pause') : t('play')} big busy={busy} />
        <Btn icon={rtl ? 'previous' : 'next'} size={30} onPress={() => void next()} label={speech ? t('plNextSentence') : t('next')} />
        <Btn icon="forward15" size={26} onPress={() => void skip(15)} label="+15" />
      </View>

      {kind === 'bible' && track.timing?.starts?.length ? (
        <View style={[styles.verseRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Chip label={`‹ ${t('stPrevVerse')}`} onPress={() => void stepVerse(-1)} />
          <Chip label={`${t('stNextVerse')} ›`} onPress={() => void stepVerse(1)} />
        </View>
      ) : null}

      <Section icon="speed" title={t('speed')} rtl={rtl}>
        {PLAYBACK_RATES.map((r) => <Chip key={r} label={`${r}×`} active={s.rate === r} onPress={() => setRate(r)} />)}
      </Section>
      <Section icon="timer" title={t('sleepTimer')} rtl={rtl}>
        <Chip label={t('sleepOff')} active={s.sleep.kind === 'off'} onPress={() => setSleep({ kind: 'off' })} />
        {[10, 15, 30, 45, 60].map((m) => {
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
              key={`${q.n}-${q.url}-${q.title}`}
              onPress={() => s.album && void playAlbum(s.album, s.queue, i)}
              style={[styles.qRow, { flexDirection: rtl ? 'row-reverse' : 'row', backgroundColor: i === s.index ? c.chip : 'transparent' }]}>
              <Text style={[styles.qNum, { color: i === s.index ? c.tint : c.muted }]}>{i === s.index ? '♪' : i + 1}</Text>
              <Text numberOfLines={1} style={[styles.flex, { color: c.text, textAlign: rtl ? 'right' : 'left', fontWeight: i === s.index ? '700' : '400' }]}>{q.title}</Text>
              {q.d ? <Text style={[styles.time, { color: c.muted }]}>{clock(q.d)}</Text> : null}
            </Pressable>
          ))}
        </View>
      ) : null}

      {kind === 'bible' && track.ref?.book && track.ref.chapter ? (
        <Pressable onPress={() => openPassage(track.ref!.book!, track.ref!.chapter!, verse || null)} style={styles.albumLink} accessibilityRole="link">
          <Text style={{ color: c.tint, fontWeight: '600' }}>{t('plOpenBible')}</Text>
        </Pressable>
      ) : kind === 'media' ? (
        <Pressable onPress={() => s.album && router.push({ pathname: '/media/[id]', params: { id: s.album.id } })} style={styles.albumLink} accessibilityRole="link">
          <Text style={{ color: c.tint, fontWeight: '600' }}>{s.album.title}</Text>
        </Pressable>
      ) : kind === 'agpeya' && track.ref?.hour ? (
        <Pressable onPress={() => router.push({ pathname: '/agpeya/[hour]', params: { hour: track.ref!.hour! } })} style={styles.albumLink} accessibilityRole="link">
          <Text style={{ color: c.tint, fontWeight: '600' }}>{track.title}</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

function Btn({ icon, size, onPress, label, big, busy }: { icon: IconName; size: number; onPress: () => void; label: string; big?: boolean; busy?: boolean }) {
  const c = useTheme();
  const on = c.dark ? '#18130e' : '#fff';
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [big ? [styles.big, { backgroundColor: c.tint }] : styles.small, { opacity: pressed ? 0.7 : 1 }]}>
      {busy ? <ActivityIndicator color={big ? on : c.tint} /> : <Icon name={icon} size={size} color={big ? on : c.text} />}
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
  verse: { fontSize: 15, fontWeight: '700' },
  voice: { fontSize: 12 },
  sentence: { marginTop: 18, padding: 16, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  barHit: { paddingVertical: 16, marginTop: 18, justifyContent: 'center' },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  knob: { position: 'absolute', width: 14, height: 14, borderRadius: 7, marginHorizontal: -7, top: 12 },
  times: { justifyContent: 'space-between' },
  time: { fontSize: 12, fontVariant: ['tabular-nums'] },
  errBox: { alignItems: 'center', gap: 8, marginTop: 8 },
  err: { color: '#c0392b', textAlign: 'center' },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 6 },
  controls: { alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 10 },
  verseRow: { justifyContent: 'center', gap: 10, marginBottom: 4 },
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
