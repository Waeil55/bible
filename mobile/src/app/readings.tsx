// The day's readings (Katameros) and the Synaxarium, for any date.
import { Text } from '@/components/ScaledText';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useButtonsRoom } from '@/components/AskFab';
import { Icon } from '@/components/Icon';
import { ErrorView, Loading, Segmented, wide } from '@/components/ui';
import { readings, synaxarium, todayIso } from '@/engine';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { usePage } from '@/lib/page';
import { focusPassage, noteReadingsOpened, useApp } from '@/lib/store';
import { bibleFont } from '@/lib/theme';
import type { Lang, ReadingItem } from '@/lib/types';

type Tab = 'katameros' | 'synaxarium';

const civil = (iso: string, lang: Lang) =>
  new Date(iso + 'T12:00:00').toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export default function ReadingsScreen() {
  const c = useTheme();
  const t = useT();
  const readLang = useApp((s) => s.prefs.readLang);
  // (?tab=syn opens on the Synaxarium, from the Today page)
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'syn' ? 'synaxarium' : 'katameros');
  const [date, setDate] = useState<string>(() => todayIso());
  const [syn, setSyn] = useState<{ m: number; d: number } | null>(null);
  const tabs: { value: Tab; label: string }[] = [{ value: 'katameros', label: t('katameros') }, { value: 'synaxarium', label: t('synaxarium') }];

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <View style={[styles.top, wide, { paddingTop: 10 }]}>
        <Segmented value={tab} onChange={setTab} options={tabs} />
      </View>
      {tab === 'katameros' ? (
        <Katameros date={date} setDate={(d) => { setDate(d); setSyn(null); }} lang={readLang} />
      ) : (
        <SynaxariumView date={date} at={syn} setAt={setSyn} setDate={(d) => { setDate(d); setSyn(null); }} lang={readLang} />
      )}
    </View>
  );
}

function DateBar({ title, sub, onPrev, onNext, onToday, isToday }: { title: string; sub?: string; onPrev: () => void; onNext: () => void; onToday: () => void; isToday: boolean }) {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  return (
    <View style={[styles.dateBar, { borderColor: c.border, backgroundColor: c.card }]}>
      <Pressable onPress={lang === 'ar' ? onNext : onPrev} style={styles.arrow} accessibilityLabel={lang === 'ar' ? t('next') : t('prev')}>
        <Icon name="left" color={c.tint} />
      </Pressable>
      <Pressable onPress={onToday} style={styles.dateMid} disabled={isToday}>
        <Text style={[styles.dateTitle, { color: c.text }]} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={[styles.dateSub, { color: c.muted }]} numberOfLines={1}>{sub}</Text> : null}
        {!isToday ? <Text style={{ color: c.tint, fontSize: 12, fontWeight: '700', marginTop: 2 }}>{t('today')}</Text> : null}
      </Pressable>
      <Pressable onPress={lang === 'ar' ? onPrev : onNext} style={styles.arrow} accessibilityLabel={lang === 'ar' ? t('prev') : t('next')}>
        <Icon name="right" color={c.tint} />
      </Pressable>
    </View>
  );
}

function Katameros({ date, setDate, lang }: { date: string; setDate: (d: string) => void; lang: Lang }) {
  const c = useTheme();
  const room = useButtonsRoom();
  const t = useT();
  const ui = useLang();
  const { data, error, loading, reload } = useAsync(() => readings(lang, date), [lang, date]);
  useEffect(() => {
    if (data) noteReadingsOpened(data.date);
  }, [data]);
  const ar = lang === 'ar';
  const align = ar ? 'right' : 'left';
  const font = bibleFont(ar);
  const today = todayIso();
  const pageInfo = useMemo(
    () => (data ? { title: `${t('readings')} · ${civil(date, ui)}`, text: data.items.map((it) => (it.k === 'r' ? `${it.ref}: ${it.verses.map((v) => v[2]).join(' ')}` : it.t)).join('\n') } : null),
    [data, t, date, ui],
  );
  usePage(pageInfo);

  return (
    <ScrollView contentContainerStyle={[styles.pad, wide, { paddingBottom: Math.max(48, room) }]}>
      <DateBar
        title={civil(date, ui)}
        sub={data ? `${data.coptic.d} ${data.coptic.month}${data.coptic.y ? ` ${data.coptic.y} ${t('copticEra')}` : ''}` : undefined}
        onPrev={() => data && setDate(data.prev)}
        onNext={() => data && setDate(data.next)}
        onToday={() => setDate(today)}
        isToday={date === today}
      />
      {loading && !data ? <Loading /> : error ? <ErrorView error={error} onRetry={reload} /> : data && !data.items.length ? (
        <Text style={[styles.empty, { color: c.muted }]}>{t('noReadings')}</Text>
      ) : data ? (
        <View>
          {data.approx ? <Text style={[styles.note, { color: c.muted, textAlign: align }]}>{t('approx')}</Text> : null}
          {data.items.map((it: ReadingItem, i: number) => {
            if (it.k === 'h') return <Text key={i} style={[it.l === 1 ? styles.h1 : styles.h2, { color: it.l === 1 ? c.tint : c.text, textAlign: align }]}>{it.t}</Text>;
            if (it.k === 'n') return <Text key={i} style={[styles.note, { color: c.muted, textAlign: align }]}>{it.t}</Text>;
            return (
              <View key={i} style={[styles.reading, { backgroundColor: c.card, borderColor: c.border }]}>
                <Pressable onPress={() => { focusPassage(it.book, it.c, it.v); router.navigate('/bible'); }} style={[styles.refRow, { flexDirection: ar ? 'row-reverse' : 'row' }]}>
                  <Text style={[styles.ref, { color: c.tint }]}>{it.ref}</Text>
                  <Icon name="book" color={c.tint} size={16} />
                </Pressable>
                <Text style={{ color: c.text, fontSize: ar ? 19 : 18, lineHeight: ar ? 34 : 28, textAlign: align, fontFamily: font, writingDirection: ar ? 'rtl' : 'ltr' }}>
                  {it.verses.map(([, vn, txt], j) => (
                    <Text key={j}>
                      <Text style={{ color: c.verseNum, fontSize: 12, fontWeight: '700' }}>{vn} </Text>
                      {txt}{' '}
                    </Text>
                  ))}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </ScrollView>
  );
}

function SynaxariumView({ date, at, setAt, setDate, lang }: { date: string; at: { m: number; d: number } | null; setAt: (x: { m: number; d: number } | null) => void; setDate: (d: string) => void; lang: Lang }) {
  const c = useTheme();
  const room = useButtonsRoom();
  const t = useT();
  const ui = useLang();
  // which saint is open; the first one for each new day
  const [opened, setOpened] = useState<{ day: unknown; i: number | null }>({ day: null, i: 0 });
  const { data, error, loading, reload } = useAsync(() => synaxarium(lang, at ? at : { date }), [lang, date, at?.m, at?.d]);
  const ar = lang === 'ar';
  const align = ar ? 'right' : 'left';
  const today = todayIso();
  const open = opened.day === data ? opened.i : 0;
  const pageInfo = useMemo(
    () => (data ? { title: `${t('synaxarium')} · ${data.coptic.d} ${data.coptic.month}`, text: data.saints.map((s) => `${s.title}\n${s.paras.join('\n')}`).join('\n\n') } : null),
    [data, t],
  );
  usePage(pageInfo);
  const setOpen = (i: number | null) => setOpened({ day: data, i });

  return (
    <ScrollView contentContainerStyle={[styles.pad, wide, { paddingBottom: Math.max(48, room) }]}>
      <DateBar
        title={data ? `${data.coptic.d} ${data.coptic.month}${data.coptic.y ? ` ${data.coptic.y} ${t('copticEra')}` : ''}` : '…'}
        sub={data?.date ? civil(data.date, ui) : undefined}
        onPrev={() => data && setAt(data.prev)}
        onNext={() => data && setAt(data.next)}
        onToday={() => setDate(today)}
        isToday={!at && date === today}
      />
      {loading && !data ? <Loading /> : error ? <ErrorView error={error} onRetry={reload} /> : data && !data.saints.length ? (
        <Text style={[styles.empty, { color: c.muted }]}>{t('noSaints')}</Text>
      ) : data ? (
        <View>
          {/* the Arabic source's own heading often names the wrong day; the date above and the intro are right */}
          {data.intro ? <Text style={[styles.note, { color: c.muted, textAlign: align }]}>{data.intro}</Text> : null}
          {data.saints.map((s, i) => (
            <View key={i} style={[styles.reading, { backgroundColor: c.card, borderColor: c.border }]}>
              <Pressable onPress={() => setOpen(open === i ? null : i)} style={[styles.refRow, { flexDirection: ar ? 'row-reverse' : 'row' }]}>
                <Icon name="saint" color={c.gold} size={18} />
                <Text style={[styles.saint, { color: c.tint, textAlign: align }]}>{s.title}</Text>
                <Icon name={open === i ? 'down' : ar ? 'left' : 'right'} color={c.muted} size={14} />
              </Pressable>
              {open === i ? (
                <View>
                  {s.paras.map((p, j) => (
                    <Text key={j} selectable style={{ color: c.text, fontSize: 17, lineHeight: ar ? 31 : 26, textAlign: align, marginBottom: 10, fontFamily: ar ? 'Amiri_400Regular' : 'CrimsonPro_400Regular' }}>{p}</Text>
                  ))}
                  {s.end ? <Text style={[styles.note, { color: c.gold, textAlign: align }]}>{s.end}</Text> : null}
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { paddingHorizontal: 16, paddingBottom: 8 },
  pad: { padding: 16, paddingBottom: 48 },
  dateBar: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, marginBottom: 14, paddingVertical: 8 },
  arrow: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  dateMid: { flex: 1, alignItems: 'center' },
  dateTitle: { fontSize: 16, fontWeight: '700' },
  dateSub: { fontSize: 13, marginTop: 2 },
  h1: { fontSize: 22, fontWeight: '800', marginTop: 18, marginBottom: 8 },
  h2: { fontSize: 17, fontWeight: '700', marginTop: 12, marginBottom: 6 },
  note: { fontSize: 14, lineHeight: 21, marginBottom: 10, fontStyle: 'italic' },
  reading: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginBottom: 12 },
  refRow: { alignItems: 'center', gap: 8, marginBottom: 8 },
  ref: { fontSize: 15, fontWeight: '800', flex: 1 },
  saint: { fontSize: 17, fontWeight: '700', flex: 1 },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 16 },
});
