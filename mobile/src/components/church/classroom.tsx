// Pieces shared by the classroom screens (app/class-*.tsx): who the reader is in a class, the "studying now" card,
// a question with its options, the countdown of a live question, the podium of the winners and the badges.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';

import { bookById } from '@/engine';
import { classKind, getClass, isOwner, myEnrollment, myMembership, type ChurchClass, type Enrollment, type Membership, type Role } from '@/lib/church';
import { BADGES, type Badge, type Challenge, type Question, type Study, type Winner } from '@/lib/classroom';
import { myUid } from '@/lib/cloud';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { t as translate, type StringKey } from '@/lib/i18n';
import { useApp } from '@/lib/store';
import type { Lang } from '@/lib/types';
import { Icon, type IconName } from '../Icon';
import { Button } from '../ui';

export interface ClassAccess {
  k: ChurchClass;
  meeting: boolean;
  m: Membership | null;
  e: Enrollment | null;
  role: Role | null;
  /** its own teacher, the pastor or the owner: runs the classroom */
  lead: boolean;
  open: boolean;
  /** may read the class's lessons and take part in its classroom */
  canRead: boolean;
}

/** The class and the reader's place in it (the same tests as firestore.rules), loaded once per screen. */
export function useClassAccess(classId: string) {
  const session = useApp((s) => s.session);
  const t = useT();
  return useAsync<ClassAccess>(async () => {
    const k = await getClass(classId);
    if (!k) throw new Error(t('clUnavailable'));
    const meeting = classKind(k.data) === 'meeting';
    const [m, e] = await Promise.all([myMembership(k.data.churchId), meeting ? Promise.resolve(null) : myEnrollment(classId)]);
    const role = m?.status === 'active' ? m.role : null;
    const lead = isOwner() || role === 'pastor' || (role === 'teacher' && k.data.teacherId === myUid());
    const open = k.data.status === 'active';
    const canRead = lead || (open && Boolean(role) && (meeting || e?.status === 'active'));
    return { k: k.data, meeting, m, e, role, lead, open, canRead };
  }, [classId, session?.userId]);
}

/** "John 3:1–21", "Prime", "1 Tut", a book's chapter: the study's own title, or one built from its parts. */
export function studyTitle(s: Study, lang: Lang): string {
  if (s.kind === 'bible' && s.book && s.chapter) {
    const b = bookById(s.book);
    const name = b ? b[lang] : s.book;
    const range = s.from && s.to && !(s.from === 1 && !s.to) ? (s.from === s.to ? `${s.chapter}:${s.from}` : `${s.chapter}:${s.from}-${s.to}`) : String(s.chapter);
    return lang === 'ar' ? `${name} ⁦${range}⁩` : `${name} ${range}`;
  }
  return s.title;
}
export const studyIcon = (s: Study): IconName => (s.kind === 'bible' ? 'book' : s.kind === 'agpeya' ? 'agpeya' : s.kind === 'saint' ? 'saint' : 'library');

/** The "studying now" card on the class page: what it is, the teacher's word, and the way in. */
export function StudyCard({ classId, study, lead, canOpen }: { classId: string; study: Study | null | undefined; lead: boolean; canOpen: boolean }) {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const row = { flexDirection: rtl ? ('row-reverse' as const) : ('row' as const) };
  return (
    <View style={[st.study, { backgroundColor: c.card, borderColor: c.gold }]}>
      <View style={[st.studyHead, row]}>
        <Icon name={study ? studyIcon(study) : 'book'} color={c.gold} size={20} />
        <Text style={[st.studyLabel, { color: c.gold }, align]}>{t('crNow')}</Text>
      </View>
      {study ? (
        <>
          <Text style={[st.studyTitle, { color: c.text }, align]}>{studyTitle(study, lang)}</Text>
          {study.note ? <Text style={[{ color: c.text, fontSize: 15, lineHeight: 23 }, align]}>{study.note}</Text> : null}
          <View style={[st.row, row]}>
            {canOpen ? <Button title={t('crOpenStudy')} icon="eye" small onPress={() => router.push({ pathname: '/class-study', params: { id: classId } })} /> : null}
            {lead ? <Button title={t('crChangeStudy')} icon="edit" kind="soft" small onPress={() => router.push({ pathname: '/class-pick', params: { id: classId } })} /> : null}
          </View>
        </>
      ) : (
        <>
          <Text style={[{ color: c.muted, lineHeight: 21 }, align]}>{t('crNoStudy')}</Text>
          {lead ? <Button title={t('crChooseStudy')} icon="plus" small onPress={() => router.push({ pathname: '/class-pick', params: { id: classId } })} /> : null}
        </>
      )}
    </View>
  );
}

/** A tile in the class page's grid of tools. */
export function Tool({ icon, title, detail, onPress, hot }: { icon: IconName; title: string; detail?: string; onPress: () => void; hot?: boolean }) {
  const c = useTheme();
  const rtl = useLang() === 'ar';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [st.tool, { backgroundColor: hot ? c.tint : c.card, borderColor: c.border, opacity: pressed ? 0.8 : 1 }]}>
      <Icon name={icon} color={hot ? (c.dark ? '#18130e' : '#fff') : c.tint} size={24} />
      <Text style={[st.toolTitle, { color: hot ? (c.dark ? '#18130e' : '#fff') : c.text, textAlign: rtl ? 'right' : 'left' }]} numberOfLines={1}>{title}</Text>
      {detail ? <Text style={[st.toolDetail, { color: hot ? (c.dark ? '#3a2410' : 'rgba(255,255,255,0.85)') : c.muted, textAlign: rtl ? 'right' : 'left' }]} numberOfLines={2}>{detail}</Text> : null}
    </Pressable>
  );
}

/** One question with its options; `chosen` and `right` colour the options once the answer is known. */
export function QuestionView({ q, i, n, chosen, right, onChoose, disabled, big }: { q: Question; i: number; n: number; chosen: number | null; right: number | null; onChoose?: (k: number) => void; disabled?: boolean; big?: boolean }) {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const colors = ['#c0392b', '#2b6cb0', '#c9961a', '#2f7d4a'];
  const shapes: IconName[] = ['flame', 'star', 'leaf', 'bolt'];
  return (
    <View style={st.qWrap}>
      <Text style={[st.qCount, { color: c.muted }, align]}>{t('quizOf', { i: i + 1, n })}</Text>
      <Text selectable style={[st.q, big && { fontSize: 22, lineHeight: 32 }, { color: c.text }, align]}>{q.q}</Text>
      <View style={st.options}>
        {q.options.map((o, k) => {
          const isRight = right != null && k === right;
          const isWrong = chosen === k && right != null && k !== right;
          const mine = chosen === k && right == null;
          const bg = isRight ? 'rgba(47,125,74,0.16)' : isWrong ? 'rgba(192,57,43,0.12)' : mine ? c.chip : c.card;
          return (
            <Pressable
              key={k}
              onPress={() => onChoose?.(k)}
              disabled={disabled || !onChoose || chosen != null}
              accessibilityRole="button"
              style={({ pressed }) => [st.option, { flexDirection: rtl ? 'row-reverse' : 'row', borderColor: isRight ? '#2f7d4a' : isWrong ? '#c0392b' : mine ? c.tint : c.border, backgroundColor: bg, opacity: pressed ? 0.7 : 1 }]}>
              <View style={[st.shape, { backgroundColor: colors[k % 4] }]}>
                <Icon name={shapes[k % 4]} color="#fff" size={16} />
              </View>
              <Text style={[st.optionText, { color: c.text }, align]}>{o}</Text>
              {isRight ? <Icon name="check" color="#2f7d4a" size={20} /> : isWrong ? <Icon name="close" color="#c0392b" size={20} /> : null}
            </Pressable>
          );
        })}
      </View>
      {right != null && q.why ? <Text style={[st.why, { color: c.muted }, align]}>{q.why}</Text> : null}
    </View>
  );
}

/** The seconds left of a live question, from the server's opening time; a bar that shrinks. */
export function Countdown({ openedAt, seconds, onEnd }: { openedAt: number; seconds: number; onEnd?: () => void }) {
  const c = useTheme();
  const t = useT();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, seconds - (now - openedAt) / 1000);
  const ended = left <= 0;
  useEffect(() => {
    if (ended) onEnd?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended]);
  const frac = seconds ? left / seconds : 0;
  return (
    <View style={st.count}>
      <View style={[st.bar, { backgroundColor: c.chip }]}>
        <View style={{ width: `${frac * 100}%`, height: '100%', backgroundColor: frac < 0.25 ? '#c0392b' : c.tint, borderRadius: 4 }} />
      </View>
      <Text style={[st.countText, { color: frac < 0.25 ? '#c0392b' : c.text }]}>{t('crTimeLeft', { n: Math.ceil(left) })}</Text>
    </View>
  );
}

/** The three winners on a podium that rises when shown (the first in the middle, highest). */
export function Podium({ winners, prize, message }: { winners: Winner[]; prize?: string; message?: string }) {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const [rise] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(rise, { toValue: 1, friction: 6, tension: 40, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [rise]);
  const me = myUid();
  const places = [winners[1], winners[0], winners[2]];
  const heights = [84, 120, 64];
  const labels = [t('crSecond'), t('crFirst'), t('crThird')];
  const medals = ['#b9bcc4', '#d9a92a', '#b87333'];
  const order = rtl ? [2, 1, 0] : [0, 1, 2];
  return (
    <View style={st.podiumWrap}>
      <Text style={[st.podiumTitle, { color: c.gold }]}>{t('crPodium')}</Text>
      <View style={[st.podium, { flexDirection: 'row' }]}>
        {order.map((slot) => {
          const w = places[slot];
          return (
            <View key={slot} style={st.podiumCol}>
              {w ? (
                <>
                  <Icon name={slot === 1 ? 'crown' : 'medal'} color={medals[slot]} size={slot === 1 ? 30 : 22} />
                  <Text style={[st.podiumName, { color: w.uid === me ? c.tint : c.text }]} numberOfLines={1}>{w.uid === me ? t('crYou') : w.name || '—'}</Text>
                  <Text style={{ color: c.muted, fontSize: 12 }}>{t('crPoints', { n: w.score })}</Text>
                </>
              ) : (
                <View style={{ height: 58 }} />
              )}
              <Animated.View style={[st.block, { backgroundColor: medals[slot], height: rise.interpolate({ inputRange: [0, 1], outputRange: [8, heights[slot]] }), opacity: w ? 1 : 0.25 }]}>
                <Text style={st.blockText}>{labels[slot]}</Text>
              </Animated.View>
            </View>
          );
        })}
      </View>
      {prize ? (
        <View style={[st.prize, { backgroundColor: c.chip, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Icon name="gift" color={c.gold} size={20} />
          <Text style={[{ color: c.text, flex: 1, fontWeight: '700', textAlign: rtl ? 'right' : 'left' }]}>{t('crPrizeFor', { prize })}</Text>
        </View>
      ) : null}
      {message ? <Text style={[{ color: c.text, fontSize: 16, lineHeight: 24, textAlign: 'center', marginTop: 8 }]}>{t('crTeacherSays', { msg: message })}</Text> : null}
    </View>
  );
}

export const badgeIcon = (b: string): IconName => {
  if (b.startsWith('streak')) return 'flame';
  if (b.startsWith('cards')) return 'cards';
  if (b.startsWith('points')) return 'star';
  if (b === 'winner') return 'crown';
  if (b === 'podium' || b === 'perfect' || b === 'sharp') return 'medal';
  if (b === 'passed' || b === 'scholar') return 'school';
  if (b === 'curious') return 'hand';
  if (b === 'voice' || b === 'commenter') return 'chat';
  if (b === 'friendly') return 'love';
  if (b === 'reader') return 'book';
  return 'trophy';
};
export const badgeName = (b: string, lang: Lang): string => {
  const key = `bg${b[0].toUpperCase()}${b.slice(1)}` as StringKey;
  return (BADGES as readonly string[]).includes(b) ? translate(lang, key) : b;
};

export function BadgeChip({ badge, earned = true }: { badge: Badge | string; earned?: boolean }) {
  const c = useTheme();
  const lang = useLang();
  return (
    <View style={[st.badge, { backgroundColor: earned ? c.chip : 'transparent', borderColor: earned ? c.gold : c.border, opacity: earned ? 1 : 0.45, flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
      <Icon name={badgeIcon(badge)} color={earned ? c.gold : c.muted} size={16} />
      <Text style={{ color: earned ? c.text : c.muted, fontSize: 13, fontWeight: '600' }}>{badgeName(badge, lang)}</Text>
    </View>
  );
}

/** Whether a challenge is something a student can join right now. */
export const isLive = (ch: Challenge) => ch.status === 'live';

/** A row header with a title and something at its end. */
export function Head({ title, children }: { title: string; children?: ReactNode }) {
  const c = useTheme();
  const rtl = useLang() === 'ar';
  return (
    <View style={[st.head, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <Text style={[st.headTitle, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{title}</Text>
      {children}
    </View>
  );
}

export function useRtl() {
  const rtl = useLang() === 'ar';
  return useMemo(() => ({ rtl, align: { textAlign: rtl ? ('right' as const) : ('left' as const) }, row: { flexDirection: rtl ? ('row-reverse' as const) : ('row' as const) } }), [rtl]);
}

const st = StyleSheet.create({
  study: { borderRadius: 16, borderWidth: 1.5, padding: 14, gap: 8 },
  studyHead: { alignItems: 'center', gap: 8 },
  studyLabel: { fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  studyTitle: { fontSize: 20, fontWeight: '800' },
  row: { gap: 8, flexWrap: 'wrap', marginTop: 4 },
  tool: { width: '48%', borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 6, minHeight: 96 },
  toolTitle: { fontSize: 15, fontWeight: '700' },
  toolDetail: { fontSize: 12.5, lineHeight: 17 },
  qWrap: { gap: 12 },
  qCount: { fontSize: 13, fontWeight: '600' },
  q: { fontSize: 19, lineHeight: 29, fontWeight: '600' },
  options: { gap: 10 },
  option: { alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1.5 },
  shape: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  optionText: { flex: 1, fontSize: 17, lineHeight: 24 },
  why: { fontSize: 14, lineHeight: 21 },
  count: { gap: 6, alignItems: 'center' },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden', alignSelf: 'stretch' },
  countText: { fontSize: 15, fontWeight: '800' },
  podiumWrap: { alignItems: 'stretch', gap: 10, paddingVertical: 8 },
  podiumTitle: { fontSize: 14, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.8, textAlign: 'center' },
  podium: { alignItems: 'flex-end', justifyContent: 'center', gap: 8 },
  podiumCol: { flex: 1, alignItems: 'center', gap: 4 },
  podiumName: { fontSize: 15, fontWeight: '800', maxWidth: '100%' },
  block: { alignSelf: 'stretch', borderTopLeftRadius: 10, borderTopRightRadius: 10, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 8 },
  blockText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  prize: { borderRadius: 12, padding: 12, gap: 10, alignItems: 'center' },
  badge: { alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  head: { alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 16, marginBottom: 8 },
  headTitle: { fontSize: 18, fontWeight: '800', flex: 1 },
});
