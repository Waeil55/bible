// The Bible timeline: from Creation to John's Revelation, era by era. Each event has its approximate date and its
// verses: a tap shows them, and a verse opens in the reader. The chips at the top jump to an era and follow the reading.
import { Text } from '@/components/ScaledText';
import { Stack } from 'expo-router';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { Icon } from '@/components/Icon';
import { Chip, ChipRow, ErrorView, Loading, wide } from '@/components/ui';
import { VerseRef } from '@/components/VerseRef';
import { bookById } from '@/engine';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { openPassage } from '@/lib/refs';
import { useApp } from '@/lib/store';
import { eraSpan, loadTimeline, parseRef, refLabel, timelineIn, yearLabel, type TimelineEvent } from '@/lib/study';

const RAIL = 26;

export default function TimelineScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = rtl ? 'right' : 'left';
  const row = rtl ? 'row-reverse' : 'row';
  const last = useApp((s) => s.history.last);
  const { data, error, loading, reload } = useAsync(() => loadTimeline(), []);
  const scroller = useRef<ScrollView>(null);
  const eraY = useRef<number[]>([]);
  const eventY = useRef<Record<string, number>>({});
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [era, setEra] = useState(0);
  const [chosen, setChosen] = useState('');

  const eras = data?.eras;
  const yours = useMemo(() => (eras ? timelineIn(eras, last.book, last.chapter) : []), [eras, last.book, last.chapter]);
  const mine = useMemo(() => new Set(yours.map(([i, j]) => `${i}.${j}`)), [yours]);

  const toggle = useCallback((key: string) => setOpen((o) => ({ ...o, [key]: !o[key] })), []);
  const goEra = (i: number) => {
    setEra(i);
    scroller.current?.scrollTo({ y: Math.max(0, (eraY.current[i] ?? 0) - 8), animated: true });
  };
  const goEvent = (key: string) => {
    setOpen((o) => ({ ...o, [key]: true }));
    setChosen(key);
    const i = Number(key.split('.')[0]);
    scroller.current?.scrollTo({ y: Math.max(0, (eraY.current[i] ?? 0) + (eventY.current[key] ?? 0) - 12), animated: true });
  };
  // the era chip follows the reading
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y + 80;
    let now = 0;
    eraY.current.forEach((top, i) => { if (top <= y) now = i; });
    if (now !== era) setEra(now);
  };

  if (loading && !data) return <Loading />;
  if (!eras) return <ErrorView error={error || new Error(t('offlineError'))} onRetry={reload} />;

  const place = `${bookById(last.book)?.[lang] || last.book} ${last.chapter}`;
  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <Stack.Screen options={{ title: t('timeline') }} />
      <View style={[styles.chips, { borderBottomColor: c.border, backgroundColor: c.bg }]}>
        <ChipRow style={styles.chipPad}>
          {eras.map((e, i) => <Chip key={e.id} label={e[lang]} active={i === era} onPress={() => goEra(i)} />)}
        </ChipRow>
      </View>
      <ScrollView ref={scroller} style={styles.flex} contentContainerStyle={[styles.pad, wide]} onScroll={onScroll} scrollEventThrottle={64}>
        <Text style={[styles.intro, { color: c.muted, textAlign: align }]}>{t('tlIntro')} {t('tlTap')}</Text>
        {yours.length ? (
          <View style={[styles.yours, { backgroundColor: c.chip }]}>
            <Text style={[styles.yoursTitle, { color: c.text, textAlign: align }]}>{t('tlYours')} · {place}</Text>
            <View style={[styles.wrap, { flexDirection: row }]}>
              {yours.map(([i, j]) => (
                <Chip key={`${i}.${j}`} label={eras[i].events[j][lang]} onPress={() => goEvent(`${i}.${j}`)} />
              ))}
            </View>
          </View>
        ) : null}
        {eras.map((e, i) => {
          const span = eraSpan(e, lang);
          const note = lang === 'ar' ? e.arNote : e.enNote;
          return (
            <View key={e.id} onLayout={(ev) => { eraY.current[i] = ev.nativeEvent.layout.y; }}>
              <View style={styles.eraHead}>
                <Text style={[styles.eraTitle, { color: c.text, textAlign: align }]}>{e[lang]}</Text>
                {span ? <Text style={[styles.eraSpan, { color: c.tint, textAlign: align }]}>{span}</Text> : null}
                {note ? <Text style={[styles.eraNote, { color: c.muted, textAlign: align }]}>{note}</Text> : null}
              </View>
              {e.events.map((ev, j) => {
                const key = `${i}.${j}`;
                return (
                  <View key={key} onLayout={(l) => { eventY.current[key] = l.nativeEvent.layout.y; }}>
                    <EventRow ev={ev} id={key} first={j === 0} lastOne={j === e.events.length - 1} open={!!open[key]} yours={mine.has(key)} chosen={chosen === key} onToggle={toggle} />
                  </View>
                );
              })}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const EventRow = memo(function EventRow({ ev, id, first, lastOne, open, yours, chosen, onToggle }: {
  ev: TimelineEvent; id: string; first: boolean; lastOne: boolean; open: boolean; yours: boolean; chosen: boolean; onToggle: (id: string) => void;
}) {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = rtl ? 'right' : 'left';
  const when = yearLabel(ev, lang);
  const tag = ev.from === 'tradition' ? t('tlTradition') : ev.from === 'history' ? t('tlHistory') : '';
  const lit = yours || chosen;
  return (
    <View style={[styles.event, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      {/* the line of time, with this event's dot on it */}
      <View style={styles.rail}>
        <View style={[styles.line, { backgroundColor: c.border, top: first ? 22 : 0, bottom: lastOne ? undefined : 0, height: lastOne ? 22 : undefined }]} />
        <View style={[styles.dot, { backgroundColor: ev.y !== undefined ? c.tint : c.bg, borderColor: c.tint }]} />
      </View>
      <Pressable
        onPress={() => onToggle(id)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.card, { backgroundColor: c.card, borderColor: lit ? c.tint : c.border, borderWidth: lit ? 1.5 : StyleSheet.hairlineWidth, opacity: pressed ? 0.85 : 1 }]}>
        <View style={[styles.top, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          {when ? <Text style={[styles.when, { color: c.tint }]}>{when}</Text> : null}
          {tag ? <Text style={[styles.tag, { color: c.muted, backgroundColor: c.chip }]}>{tag}</Text> : null}
          <View style={styles.flex} />
          {ev.refs.length ? <Icon name={open ? 'down' : rtl ? 'left' : 'right'} size={13} color={c.muted} /> : null}
        </View>
        <Text style={[styles.title, { color: c.text, textAlign: align }]}>{ev[lang]}</Text>
        <Text style={[styles.note, { color: c.text, textAlign: align }]}>{lang === 'ar' ? ev.arNote : ev.enNote}</Text>
        {open ? (
          <View style={styles.verses}>
            {ev.refs.map((r) => <VerseRef key={r} id={r} />)}
          </View>
        ) : ev.refs.length ? (
          <View style={[styles.wrap, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            {ev.refs.map((r) => (
              <Pressable
                key={r}
                onPress={() => { const p = parseRef(r); if (p) openPassage(p.book, p.chapter, p.verse); }}
                accessibilityRole="link"
                style={({ pressed }) => [styles.ref, { backgroundColor: c.chip, opacity: pressed ? 0.6 : 1 }]}>
                <Text style={{ color: c.tint, fontSize: 13, fontWeight: '700' }}>{refLabel(r, lang)}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chips: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  chipPad: { paddingHorizontal: 16 },
  pad: { padding: 16, paddingBottom: 72 },
  intro: { fontSize: 13.5, lineHeight: 20, marginBottom: 12 },
  yours: { borderRadius: 16, padding: 12, gap: 8, marginBottom: 8 },
  yoursTitle: { fontSize: 14, fontWeight: '700' },
  wrap: { flexWrap: 'wrap', gap: 6 },
  eraHead: { paddingTop: 18, paddingBottom: 10, gap: 2 },
  eraTitle: { fontSize: 24, fontWeight: '800' },
  eraSpan: { fontSize: 13.5, fontWeight: '700' },
  eraNote: { fontSize: 13.5, lineHeight: 19 },
  event: { alignItems: 'stretch' },
  rail: { width: RAIL, alignItems: 'center' },
  line: { position: 'absolute', width: 2, borderRadius: 1 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, marginTop: 17 },
  card: { flex: 1, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 11, marginBottom: 10, gap: 4 },
  top: { alignItems: 'center', gap: 8 },
  when: { fontSize: 12.5, fontWeight: '800', letterSpacing: 0.2 },
  tag: { fontSize: 11.5, fontWeight: '700', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' },
  title: { fontSize: 17, fontWeight: '800' },
  note: { fontSize: 15, lineHeight: 22 },
  verses: { marginTop: 6 },
  ref: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
});
