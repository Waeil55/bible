// Reading plans (the same plans as the website). Chapters tick themselves when the reader reaches their last verse.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, Chip, SectionTitle } from '@/components/ui';
import { bookById, getBooks } from '@/engine';
import type { StringKey } from '@/lib/i18n';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { focusPassage, setPlan, useApp, type Plan } from '@/lib/store';
import type { Book, Lang } from '@/lib/types';

type PlanId = 'year' | 'all' | 'nt' | 'gospels' | 'ps';
type Ch = [string, number];

const PLANS: PlanId[] = ['year', 'all', 'nt', 'gospels', 'ps'];
const PLAN_BOOKS: Record<PlanId, (b: Book) => boolean> = {
  year: (b) => b.testament === 'OT' || b.testament === 'NT',
  all: () => true,
  nt: (b) => b.testament === 'NT',
  gospels: (b) => ['Matt', 'Mark', 'Luke', 'John'].includes(b.id),
  ps: (b) => ['Ps', 'Prov'].includes(b.id),
};
const PLAN_DAYS: Record<PlanId, number> = { year: 365, all: 365, nt: 90, gospels: 30, ps: 31 };
const PLAN_NAME: Record<PlanId, StringKey> = { year: 'planYear', all: 'planAll', nt: 'planNT', gospels: 'planGospels', ps: 'planPs' };
const ORDER = { OT: 0, DC: 1, NT: 2 } as const;

function planChapters(id: PlanId): Ch[] {
  const books = getBooks().filter(PLAN_BOOKS[id]);
  // the deuterocanon sits after the Old Testament in the "whole Bible" plan
  if (id === 'all') books.sort((a, b) => ORDER[a.testament] - ORDER[b.testament]);
  const out: Ch[] = [];
  for (const b of books) for (let c = 1; c <= b.chapters; c++) out.push([b.id, c]);
  return out;
}
function planDays(id: PlanId): Ch[][] {
  const ch = planChapters(id);
  const n = PLAN_DAYS[id];
  return Array.from({ length: n }, (_, d) => ch.slice(Math.round((d * ch.length) / n), Math.round(((d + 1) * ch.length) / n)));
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (s: string | null) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || '');
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(s || Date.now());
  d.setHours(0, 0, 0, 0);
  return Number.isNaN(d.getTime()) ? new Date(new Date().setHours(0, 0, 0, 0)) : d;
};
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fmt = (d: Date, lang: Lang, long?: boolean) =>
  d.toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : { weekday: 'short', day: 'numeric', month: 'short' });
const chKey = (b: string, c: number) => `${b}:${c}`;

function dayLabel(list: Ch[], lang: Lang) {
  const groups: { b: string; from: number; to: number }[] = [];
  for (const [b, c] of list) {
    const g = groups[groups.length - 1];
    if (g && g.b === b && g.to === c - 1) g.to = c;
    else groups.push({ b, from: c, to: c });
  }
  return groups.map((g) => `${bookById(g.b)?.[lang] || g.b} ${g.from}${g.to > g.from ? '–' + g.to : ''}`).join(lang === 'ar' ? '، ' : ', ');
}

export default function PlanScreen() {
  const plan = useApp((s) => s.plan);
  return plan.id && plan.id in PLAN_DAYS ? <ActivePlan plan={plan} id={plan.id as PlanId} /> : <ChoosePlan />;
}

function ChoosePlan() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const [offset, setOffset] = useState(0);
  const start = addDays(parse(null), offset);
  const rtl = lang === 'ar';
  const counts = useMemo(() => Object.fromEntries(PLANS.map((p) => [p, planChapters(p).length])), []);
  return (
    <FlatList
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={styles.pad}
      data={PLANS}
      keyExtractor={(p) => p}
      ListHeaderComponent={
        <View style={styles.gap}>
          <Text style={[styles.sub, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('planIntro')}</Text>
          <SectionTitle>{t('startDate')}</SectionTitle>
          <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Chip label={t('startToday')} active={offset === 0} onPress={() => setOffset(0)} />
            <Chip label={t('startTomorrow')} active={offset === 1} onPress={() => setOffset(1)} />
            <DateStepper date={start} onStep={(n) => setOffset((o) => o + n)} />
          </View>
        </View>
      }
      renderItem={({ item: p }) => (
        <Pressable
          onPress={() => setPlan({ id: p, start: iso(start), done: {}, read: {} })}
          style={({ pressed }) => [styles.card, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}>
          <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Icon name="plan" color={c.gold} size={22} />
            <View style={styles.flex}>
              <Text style={[styles.cardTitle, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{t(PLAN_NAME[p])}</Text>
              <Text style={{ color: c.muted, textAlign: rtl ? 'right' : 'left' }}>{`${counts[p]} ${t('chapters')} · ${PLAN_DAYS[p]} ${t('days')}`}</Text>
            </View>
          </View>
        </Pressable>
      )}
    />
  );
}

function DateStepper({ date, onStep }: { date: Date; onStep: (n: number) => void }) {
  const c = useTheme();
  const lang = useLang();
  const rtl = lang === 'ar';
  return (
    <View style={[styles.stepper, { backgroundColor: c.chip, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <Pressable onPress={() => onStep(-1)} hitSlop={8} accessibilityLabel="-1">
        <Icon name={rtl ? 'right' : 'left'} color={c.tint} size={16} />
      </Pressable>
      <Text style={{ color: c.text, fontWeight: '600' }}>{fmt(date, lang)}</Text>
      <Pressable onPress={() => onStep(1)} hitSlop={8} accessibilityLabel="+1">
        <Icon name={rtl ? 'left' : 'right'} color={c.tint} size={16} />
      </Pressable>
    </View>
  );
}

function ActivePlan({ plan, id }: { plan: Plan; id: PlanId }) {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const [showAll, setShowAll] = useState(false);
  const days = useMemo(() => planDays(id), [id]);
  const n = days.length;
  const start = parse(plan.start);
  const raw = Math.floor((parse(null).getTime() - start.getTime()) / 864e5 + 0.5);
  const today = Math.max(0, Math.min(n - 1, raw));
  const total = days.reduce((a, d) => a + d.length, 0);
  const doneDays = days.map((d, i) => !!plan.done[i] || (d.length > 0 && d.every(([b, ch]) => plan.read[chKey(b, ch)])));
  const readCh = days.flat().filter(([b, ch]) => plan.read[chKey(b, ch)]).length;
  const doneCount = doneDays.filter(Boolean).length;
  const pct = Math.round((100 * doneCount) / n);
  const missed = Array.from({ length: Math.max(0, Math.min(raw, n)) }, (_, i) => i).filter((i) => !doneDays[i] && i !== today);
  const finished = doneCount === n;
  const firstUnread = (() => {
    for (let i = 0; i < n; i++) if (!doneDays[i]) { const ch = days[i].find(([b, k]) => !plan.read[chKey(b, k)]); if (ch) return ch; }
    return null;
  })();

  const open = ([b, ch]: Ch) => { focusPassage(b, ch); router.navigate('/'); };
  const toggleDay = (i: number) => {
    const done = { ...plan.done };
    const read = { ...plan.read };
    // ticking a day marks all its chapters read; unticking clears them
    if (!doneDays[i]) { done[i] = true; for (const [b, ch] of days[i]) read[chKey(b, ch)] = true; }
    else { delete done[i]; for (const [b, ch] of days[i]) delete read[chKey(b, ch)]; }
    setPlan({ ...plan, done, read });
  };
  const toggleCh = ([b, ch]: Ch) => {
    const read = { ...plan.read };
    if (read[chKey(b, ch)]) delete read[chKey(b, ch)];
    else read[chKey(b, ch)] = true;
    setPlan({ ...plan, read });
  };

  const dayCard = (i: number, big?: boolean) => (
    <View key={i} style={[styles.card, { backgroundColor: c.card, borderColor: big ? c.tint : c.border, borderWidth: big ? 1.5 : StyleSheet.hairlineWidth }]}>
      <Pressable onPress={() => toggleDay(i)} style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]} accessibilityRole="checkbox" accessibilityState={{ checked: doneDays[i] }}>
        <View style={[styles.box, { borderColor: c.tint, backgroundColor: doneDays[i] ? c.tint : 'transparent' }]}>
          {doneDays[i] ? <Icon name="check" color="#fff" size={14} /> : null}
        </View>
        <Text style={[styles.flex, { color: c.text, fontWeight: '700', textAlign: rtl ? 'right' : 'left' }]}>
          {t('dayOf', { d: i + 1, n })}
          <Text style={{ color: c.muted, fontWeight: '400' }}>{`  ·  ${fmt(addDays(start, i), lang)}`}</Text>
        </Text>
      </Pressable>
      <View style={[styles.links, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        {days[i].map((ch) => {
          const r = !!plan.read[chKey(ch[0], ch[1])];
          return (
            <Pressable key={chKey(ch[0], ch[1])} onPress={() => open(ch)} onLongPress={() => toggleCh(ch)} style={[styles.link, { backgroundColor: r ? c.tint : c.chip }]}>
              <Text style={{ color: r ? '#fff' : c.text, fontSize: 14, fontWeight: '600' }}>{`${r ? '✓ ' : ''}${bookById(ch[0])?.[lang] || ch[0]} ${ch[1]}`}</Text>
            </Pressable>
          );
        })}
      </View>
      {!big ? null : <Text style={{ color: c.muted, fontSize: 12, textAlign: rtl ? 'right' : 'left' }}>{dayLabel(days[i], lang)}</Text>}
    </View>
  );

  const header = (
    <View style={styles.gap}>
      <Text style={[styles.title, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{t(PLAN_NAME[id])}</Text>
      <Text style={[styles.sub, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{`${t('startDate')}: ${fmt(start, lang, true)}`}</Text>
      <View style={[styles.bar, { backgroundColor: c.chip }]}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: c.tint, alignSelf: rtl ? 'flex-end' : 'flex-start' }]} />
      </View>
      <Text style={[styles.sub, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>
        {[t('progress', { p: pct }), t('readCount', { r: readCh, n: total }), missed.length ? t('behind', { n: missed.length }) : ''].filter(Boolean).join(' · ')}
      </Text>
      {finished ? (
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.tint }]}>
          <Text style={[styles.cardTitle, { color: c.tint, textAlign: 'center' }]}>{t('planDone')}</Text>
        </View>
      ) : (
        <>
          {raw < 0 ? <Text style={[styles.sub, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('notStarted', { d: fmt(start, lang, true) })}</Text> : null}
          {firstUnread ? <Button title={`${t('continueRead')}: ${bookById(firstUnread[0])?.[lang] || firstUnread[0]} ${firstUnread[1]}`} icon="book" onPress={() => open(firstUnread)} /> : null}
          <SectionTitle>{t('todayReading')}</SectionTitle>
          {dayCard(today, true)}
          {missed.length ? <SectionTitle>{t('missed')}</SectionTitle> : null}
          {missed.slice(-7).map((i) => dayCard(i))}
          {today < n - 1 ? <SectionTitle>{t('upcoming')}</SectionTitle> : null}
          {Array.from({ length: Math.min(5, n - today - 1) }, (_, k) => dayCard(today + 1 + k))}
        </>
      )}
      <Text style={[styles.sub, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('autoNote')}</Text>
      <Button title={`${t('allDays')} (${n})`} kind="ghost" icon={showAll ? 'down' : rtl ? 'left' : 'right'} onPress={() => setShowAll((v) => !v)} />
    </View>
  );

  const footer = (
    <View style={[styles.gap, { marginTop: 18 }]}>
      <SectionTitle>{t('startDate')}</SectionTitle>
      <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <DateStepper date={start} onStep={(k) => setPlan({ ...plan, start: iso(addDays(start, k)) })} />
      </View>
      {finished ? <Button title={t('restart')} onPress={() => setPlan({ id, start: iso(parse(null)), done: {}, read: {} })} /> : null}
      <Button title={t('stopPlan')} kind="ghost" icon="stop" onPress={() => setPlan({ id: null, start: null, done: {}, read: {} })} />
    </View>
  );

  return (
    <FlatList
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={styles.pad}
      data={showAll ? days.map((_, i) => i) : []}
      keyExtractor={(i) => String(i)}
      initialNumToRender={14}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      renderItem={({ item: i }) => (
        <View>
          {i % 7 === 0 ? <SectionTitle>{t('week', { w: i / 7 + 1 })}</SectionTitle> : null}
          {dayCard(i, i === today && !finished)}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: 16, paddingBottom: 60 },
  gap: { gap: 10 },
  row: { alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  sub: { fontSize: 14, lineHeight: 20 },
  title: { fontSize: 24, fontWeight: '800' },
  card: { padding: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, gap: 10, marginBottom: 8 },
  cardTitle: { fontSize: 17, fontWeight: '700' },
  stepper: { alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18 },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  links: { flexWrap: 'wrap', gap: 6 },
  link: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14 },
});
