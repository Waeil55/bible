// The class's flashcards (?id=class): verses to learn by heart, questions and answers, saints and feasts. The
// teacher builds the deck (by hand, from the study's verses, from today's saints); every student reviews it with
// spaced repetition (lib/spaced.ts), kept on their phone; the cards reviewed count for the class (points, streak).
import { Text } from '@/components/ScaledText';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { studyTitle, useClassAccess, useRtl } from '@/components/church/classroom';
import { Icon } from '@/components/Icon';
import { Button, Empty, ErrorView, Field, Loading, SectionTitle, Segmented, wide } from '@/components/ui';
import { bookById, loadChapter, synaxarium } from '@/engine';
import { addCard, addCards, cards as loadCards, classActivity, deleteCard, type Card, type CardKind, type Study } from '@/lib/classroom';
import type { Doc } from '@/lib/cloud';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { dueCards, fresh, review, summary, type CardState, type Grade } from '@/lib/spaced';
import { useApp } from '@/lib/store';
import { bibleFont } from '@/lib/theme';

const key = (classId: string) => `agape.cards.${classId}`;

export default function ClassCardsScreen() {
  const p = useLocalSearchParams<{ id: string; from?: string }>();
  const classId = String(p.id);
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const { align, row } = useRtl();
  const readLang = useApp((s) => s.prefs.readLang);
  const access = useClassAccess(classId);
  const canRead = access.data?.canRead ?? false;
  const lead = access.data?.lead ?? false;
  const study = access.data?.k.study as Study | null | undefined;
  const deck = useAsync(() => (canRead ? loadCards(classId) : Promise.resolve([] as Doc<Card>[])), [classId, canRead]);
  const [states, setStates] = useState<Record<string, CardState>>({});
  const [loadedStates, setLoadedStates] = useState(false);
  const [mode, setMode] = useState<'deck' | 'review' | 'add'>(p.from === 'study' ? 'add' : 'deck');
  const [queue, setQueue] = useState<Doc<Card>[]>([]);
  const [flipped, setFlipped] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const [draft, setDraft] = useState<{ kind: CardKind; front: string; back: string }>({ kind: 'verse', front: '', back: '' });

  useEffect(() => {
    void AsyncStorage.getItem(key(classId)).then((v) => {
      try {
        const parsed = v ? JSON.parse(v) : {};
        if (parsed && typeof parsed === 'object') setStates(parsed);
      } catch {
        /* a fresh start */
      }
      setLoadedStates(true);
    });
  }, [classId]);
  const saveStates = (next: Record<string, CardState>) => {
    setStates(next);
    void AsyncStorage.setItem(key(classId), JSON.stringify(next)).catch(() => undefined);
  };
  const items = useMemo(() => deck.data || [], [deck.data]);
  const sum = useMemo(() => summary(items, states, now), [items, states, now]);

  const startReview = () => {
    const due = dueCards(items, states, now);
    if (!due.length) return;
    setQueue(due);
    setFlipped(false);
    setReviewed(0);
    setMode('review');
  };
  const grade = (g: Grade) => {
    const card = queue[0];
    if (!card) return;
    const next = review(states[card.id] || fresh(), g);
    saveStates({ ...states, [card.id]: next });
    void Haptics.selectionAsync().catch(() => undefined);
    const rest = queue.slice(1);
    // a card forgotten comes round again at the end of this sitting
    setQueue(g === 'again' ? [...rest, card] : rest);
    setFlipped(false);
    setReviewed((n) => n + 1);
    if (!rest.length || (g !== 'again' && rest.length === 0)) finish(reviewed + 1);
  };
  const finish = (n: number) => {
    setMode('deck');
    if (n > 0 && !lead) void classActivity(classId, 'cards', n).then((r) => Alert.alert(t('crCards'), t('crReviewed', { n, p: r.points })), () => undefined);
  };

  const add = async () => {
    if (!draft.front.trim() || !draft.back.trim()) return;
    setBusy(true);
    try {
      await addCard(classId, draft);
      setDraft({ ...draft, front: '', back: '' });
      deck.reload();
    } catch (e) {
      Alert.alert(t('crAddCard'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  /** Every verse of the study's passage as a card: the reference in front, the words behind. */
  const fromStudy = async () => {
    if (!study || study.kind !== 'bible' || !study.book || !study.chapter) return;
    setBusy(true);
    try {
      const ch = await loadChapter(study.book, study.chapter);
      if (!ch) throw new Error(t('crNoText'));
      const b = bookById(study.book);
      const name = b ? b[readLang] : study.book;
      const from = study.from || 1;
      const to = study.to || ch.verses.length;
      const have = new Set(items.map((x) => x.data.ref));
      const list = ch.verses.filter((v) => v.n >= from && v.n <= to && !have.has(`${study.book}.${study.chapter}.${v.n}`)).slice(0, 40)
        .map((v) => ({ kind: 'verse' as CardKind, front: `${name} ${study.chapter}:${v.n}`, back: readLang === 'ar' ? v.ar : v.en, ref: `${study.book}.${study.chapter}.${v.n}` }));
      const n = await addCards(classId, list);
      Alert.alert(t('crCards'), t('crCardsAdded', { n }));
      deck.reload();
      setMode('deck');
    } catch (e) {
      Alert.alert(t('crCardsFromStudy'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  /** Today's saints (or the study's day) as cards: the saint's name in front, the first lines of the story behind. */
  const fromSaints = async () => {
    setBusy(true);
    try {
      const s = await synaxarium(readLang, study?.kind === 'saint' && study.m && study.d ? { m: study.m, d: study.d } : {});
      if (!s || !s.saints.length) throw new Error(t('noSaints'));
      const list = s.saints.slice(0, 12).map((x) => ({ kind: 'saint' as CardKind, front: x.title, back: x.paras.join('\n').slice(0, 1200) }));
      const n = await addCards(classId, list);
      Alert.alert(t('crCards'), t('crCardsAdded', { n }));
      deck.reload();
      setMode('deck');
    } catch (e) {
      Alert.alert(t('crSaintsFromToday'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const del = (d: Doc<Card>) => Alert.alert(t('crCards'), t('crDeleteCardQ'), [
    { text: t('cancel'), style: 'cancel' },
    { text: t('delete'), style: 'destructive', onPress: () => void deleteCard(classId, d.id).then(deck.reload) },
  ]);

  if (access.error && !access.data) return <ErrorView error={access.error} onRetry={access.reload} />;
  if (!access.data || !loadedStates) return <Loading />;
  if (!canRead) return <Empty text={t('clLocked')} />;
  const ar = readLang === 'ar';
  const kindLabel = (k: CardKind) => (k === 'verse' ? t('crKindVerse') : k === 'qa' ? t('crKindQa') : t('crKindSaint'));

  let body;
  if (mode === 'review' && queue.length) {
    const card = queue[0];
    body = (
      <>
        <Text style={[{ color: c.muted, textAlign: 'center' }]}>{`${reviewed + 1} / ${reviewed + queue.length}`}</Text>
        <Pressable onPress={() => setFlipped(true)} accessibilityRole="button" style={[st.flash, { backgroundColor: c.card, borderColor: flipped ? c.gold : c.border }]}>
          <Text style={[{ color: c.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }]}>{kindLabel(card.data.kind)}</Text>
          <Text style={[st.front, { color: c.text, fontFamily: ar && card.data.kind === 'verse' ? 'Amiri_700Bold' : undefined }]}>{card.data.front}</Text>
          {flipped ? <Text style={[st.back, { color: c.text, fontFamily: card.data.kind === 'verse' ? bibleFont(ar) : undefined, textAlign: ar ? 'right' : 'left', lineHeight: ar ? 36 : 30 }]} selectable>{card.data.back}</Text> : <Text style={{ color: c.tint, fontWeight: '700' }}>{t('crShowBack')}</Text>}
        </Pressable>
        {flipped ? (
          <View style={[st.grades, row]}>
            <GradeBtn label={t('crAgain')} color="#c0392b" onPress={() => grade('again')} />
            <GradeBtn label={t('crHard')} color="#c9961a" onPress={() => grade('hard')} />
            <GradeBtn label={t('crGood')} color="#2f7d4a" onPress={() => grade('good')} />
            <GradeBtn label={t('crEasy')} color="#2b6cb0" onPress={() => grade('easy')} />
          </View>
        ) : null}
        <Button title={t('done')} kind="ghost" small onPress={() => finish(reviewed)} />
      </>
    );
  } else if (mode === 'add' && lead) {
    body = (
      <>
        <SectionTitle>{t('crAddCard')}</SectionTitle>
        {study?.kind === 'bible' ? <Button title={`${t('crCardsFromStudy')} · ${studyTitle(study, lang)}`} icon="book" kind="soft" onPress={() => void fromStudy()} disabled={busy} /> : null}
        <Button title={t('crSaintsFromToday')} icon="saint" kind="soft" onPress={() => void fromSaints()} disabled={busy} />
        <SectionTitle>{t('crCardKind')}</SectionTitle>
        <Segmented value={draft.kind} onChange={(k) => setDraft({ ...draft, kind: k })} options={(['verse', 'qa', 'saint'] as CardKind[]).map((k) => ({ value: k, label: kindLabel(k) }))} />
        <Field value={draft.front} onChangeText={(v) => setDraft({ ...draft, front: v })} placeholder={t('crFront')} maxLength={1500} multiline />
        <Field value={draft.back} onChangeText={(v) => setDraft({ ...draft, back: v })} placeholder={t('crBack')} maxLength={3000} multiline style={{ minHeight: 100, textAlignVertical: 'top' }} />
        {busy ? <ActivityIndicator color={c.tint} /> : <Button title={t('crAddCard')} icon="plus" onPress={() => void add()} disabled={!draft.front.trim() || !draft.back.trim()} />}
        <Button title={t('crCards')} kind="ghost" small onPress={() => setMode('deck')} />
      </>
    );
  } else {
    body = (
      <>
        <Text style={[{ color: c.muted, lineHeight: 21 }, align]}>{t('crCardsIntro')}</Text>
        <View style={[st.stats, row]}>
          <Stat label={t('crNew')} n={sum.fresh} />
          <Stat label={t('crDue')} n={sum.due} hot={sum.due > 0} />
          <Stat label={t('crLearning')} n={sum.learning} />
          <Stat label={t('crKnown')} n={sum.known} />
        </View>
        {items.length ? <Button title={sum.due + sum.fresh ? `${t('crReview')} · ${t('crDueN', { n: Math.min(20, sum.due + sum.fresh) })}` : t('crAllDone')} icon="cards" onPress={startReview} disabled={!(sum.due + sum.fresh)} /> : null}
        {lead ? <Button title={t('crAddCard')} icon="plus" kind="soft" onPress={() => setMode('add')} /> : null}
        <SectionTitle>{`${t('crCards')} (${items.length})`}</SectionTitle>
        {deck.loading && !deck.data ? <Loading /> : !items.length ? <Empty text={t('crNoCards')} /> : items.map((d) => {
          const s = states[d.id];
          const state = !s ? t('crNew') : s.due <= now ? t('crDue') : s.interval >= 21 ? t('crKnown') : t('crLearning');
          return (
            <Pressable key={d.id} onLongPress={lead ? () => del(d) : undefined} style={[st.cardRow, row, { backgroundColor: c.card, borderColor: c.border }]}>
              <Icon name={d.data.kind === 'verse' ? 'book' : d.data.kind === 'saint' ? 'saint' : 'quiz'} color={c.tint} size={18} />
              <View style={{ flex: 1 }}>
                <Text style={[{ color: c.text, fontWeight: '700' }, align]} numberOfLines={1}>{d.data.front}</Text>
                <Text style={[{ color: c.muted, fontSize: 13 }, align]} numberOfLines={1}>{d.data.back}</Text>
              </View>
              <Text style={{ color: c.muted, fontSize: 12 }}>{state}</Text>
              {lead ? <Pressable onPress={() => del(d)} hitSlop={8} accessibilityLabel={t('delete')}><Icon name="trash" color={c.muted} size={16} /></Pressable> : null}
            </Pressable>
          );
        })}
      </>
    );
  }
  return (
    <>
      <Stack.Screen options={{ title: t('crCards') }} />
      <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[st.pad, wide]} keyboardShouldPersistTaps="handled">{body}</ScrollView>
    </>
  );
}

function Stat({ label, n, hot }: { label: string; n: number; hot?: boolean }) {
  const c = useTheme();
  return (
    <View style={[st.stat, { backgroundColor: hot ? c.tint : c.card, borderColor: c.border }]}>
      <Text style={{ color: hot ? (c.dark ? '#18130e' : '#fff') : c.text, fontSize: 20, fontWeight: '800' }}>{n}</Text>
      <Text style={{ color: hot ? (c.dark ? '#3a2410' : 'rgba(255,255,255,0.9)') : c.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}
function GradeBtn({ label, color, onPress }: { label: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [st.gradeBtn, { backgroundColor: color, opacity: pressed ? 0.75 : 1 }]}>
      <Text style={{ color: '#fff', fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  pad: { padding: 16, gap: 10, paddingBottom: 60 },
  stats: { gap: 8 },
  stat: { flex: 1, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 10, alignItems: 'center', gap: 2 },
  cardRow: { alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  flash: { borderRadius: 20, borderWidth: 2, padding: 24, minHeight: 260, alignItems: 'center', justifyContent: 'center', gap: 14 },
  front: { fontSize: 24, fontWeight: '800', textAlign: 'center' },
  back: { fontSize: 19 },
  grades: { gap: 8 },
  gradeBtn: { flex: 1, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
});
