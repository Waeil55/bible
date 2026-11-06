// Today: the first page. The date (civil and Coptic), the reading streak, the verse of the day, carry on reading,
// today's part of the reading plan, the day's readings and saint, the Agpeya prayer of the hour, something to
// listen to, and a question for the Bible Helper.
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Announcement } from '@/components/Announcement';
import { Icon, type IconName } from '@/components/Icon';
import { MediaArt } from '@/components/MediaArt';
import { bookById, getBooks, loadChapter, readings, synaxarium, todayIso } from '@/engine';
import { hourAt } from '@/lib/agpeya';
import { getJSON } from '@/lib/api';
import { askHelper } from '@/lib/askHelper';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { t as translate } from '@/lib/i18n';
import { usePage } from '@/lib/page';
import { dayLabel, isPlanId, planDays, planStatus, streak } from '@/lib/plans';
import { playAlbum, toggle, usePlayer } from '@/lib/player';
import { openPassage } from '@/lib/refs';
import { useApp } from '@/lib/store';
import { useTabBarSpace } from '@/lib/tabBar';
import type { AgpeyaHourInfo, MediaAlbum, MediaIndex } from '@/lib/types';
import { dayNumber, verseOfTheDay } from '@/lib/votd';

export default function TodayScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const insets = useSafeAreaInsets();
  // room at the foot for the floating tab bar
  const tabSpace = useTabBarSpace(true);
  const { width } = useWindowDimensions();
  const readLang = useApp((s) => s.prefs.readLang);
  const history = useApp((s) => s.history);
  const plan = useApp((s) => s.plan);
  const name = useApp((s) => s.profile.name);
  const date = todayIso();
  const align = rtl ? 'right' : 'left';
  const row = rtl ? 'row-reverse' : 'row';
  const ar = readLang === 'ar';

  const votd = useMemo(() => verseOfTheDay(), []);
  const verse = useAsync(() => loadChapter(votd.book, votd.chapter), [votd.book, votd.chapter]);
  const day = useAsync(() => readings(lang, date), [lang, date]);
  const saint = useAsync(() => synaxarium(lang, { date }), [lang, date]);
  const hours = useAsync(() => getJSON<AgpeyaHourInfo[]>(`agpeya/${readLang}.json`), [readLang]);
  const media = useAsync(() => getJSON<MediaIndex>(`media/${lang}.json`), [lang]);
  const album = usePlayer((s) => s.album);
  const track = usePlayer((s) => s.queue[s.index]);
  const playing = usePlayer((s) => s.playing);

  const vText = verse.data?.verses[votd.verse - 1]?.[ar ? 'ar' : 'en'] || '';
  const vRef = `${bookById(votd.book)?.[readLang] || votd.book} ${votd.chapter}${ar ? ': ' : ':'}${votd.verse}`;
  const days = streak(history.days);
  const hourId = hourAt();
  const hour = hours.data?.find((h) => h.id === hourId);
  const featured = useMemo(() => {
    const all = media.data?.categories.flatMap((k) => k.albums.map((a) => ({ ...a, cat: k.id }))) || [];
    return all.length ? all[dayNumber() % all.length] : null;
  }, [media.data]);
  const planInfo = useMemo(() => {
    if (!isPlanId(plan.id)) return null;
    const ds = planDays(plan.id, getBooks());
    return { ds, st: planStatus(plan, ds) };
  }, [plan]);
  // the helper asked about the day's readings or saints, given their words to read
  const explainReadings = () => {
    const text = (day.data?.items || []).map((it) => (it.k === 'h' ? `\n${it.t}` : it.k === 'r' ? `${it.ref}\n${it.verses.map((v) => v[2]).join(' ')}` : '')).filter(Boolean).join('\n');
    askHelper(translate(lang, 'readingsQ'), undefined, { title: day.data?.title || t('todaysReadings'), text });
  };
  const aboutSaints = () => {
    const text = (saint.data?.saints || []).map((x) => `${x.title}\n${x.paras.join('\n')}`).join('\n\n');
    askHelper(translate(lang, 'saintsQ'), undefined, { title: saint.data?.heading || t('saintOfDay'), text });
  };
  const lessons = useMemo(() => {
    const out: { head: string; ref: string }[] = [];
    let head = '';
    for (const it of day.data?.items || []) {
      if (it.k === 'h') head = it.t;
      else if (it.k === 'r') out.push({ head, ref: it.ref });
    }
    return out;
  }, [day.data]);
  const civil = new Date().toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const copt = day.data?.coptic ? `${day.data.coptic.d} ${day.data.coptic.month}${day.data.coptic.y ? ` ${day.data.coptic.y} ${t('copticEra')}` : ''}` : '';
  const wide = Math.min(width, 760);
  const saints = saint.data?.saints;
  const pageInfo = useMemo(
    () => ({
      title: `${t('today')} · ${civil}`,
      text: [vText ? `${vRef}: ${vText}` : '', copt, ...lessons.map((x) => `${x.head}: ${x.ref}`), ...(saints || []).map((s) => s.title)].filter(Boolean).join('\n'),
    }),
    [t, civil, vText, vRef, copt, lessons, saints],
  );
  usePage(pageInfo);

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.pad, { paddingTop: insets.top + 14, paddingBottom: tabSpace, width: wide, alignSelf: 'center' }]}>
      <View style={[styles.head, { flexDirection: row }]}>
        <View style={styles.flex}>
          <Text style={[styles.hello, { color: c.text, textAlign: align }]}>{name ? t('greetingName', { name }) : t('greeting')}</Text>
          <Text style={[styles.date, { color: c.muted, textAlign: align }]}>{civil}</Text>
          {copt ? <Text style={[styles.date, { color: c.gold, textAlign: align }]}>{copt}</Text> : null}
        </View>
        <Pressable onPress={() => router.push('/profile')} accessibilityRole="button" accessibilityLabel={t('profile')} style={[styles.streak, { backgroundColor: c.chip }]}>
          <Icon name="flame" size={18} color={days ? '#e0702a' : c.muted} />
          <Text style={{ color: c.text, fontWeight: '800' }}>{days}</Text>
        </Pressable>
      </View>
      <Text style={[styles.streakText, { color: c.muted, textAlign: align }]}>{days ? t('streakDays', { n: days }) : t('noStreak')}</Text>

      <Announcement />

      {/* verse of the day */}
      <View style={styles.votd}>
        <LinearGradient colors={c.dark ? ['#3a2412', '#1d140c'] : ['#7a2e12', '#b8892b']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={[styles.votdHead, { flexDirection: row }]}>
          <Icon name="quote" size={18} color="rgba(255,255,255,0.85)" />
          <Text style={styles.votdLabel}>{t('verseOfDay')}</Text>
        </View>
        <Text selectable style={[styles.votdText, { textAlign: ar ? 'right' : 'left', fontFamily: ar ? 'Amiri_400Regular' : 'CrimsonPro_400Regular' }]}>{vText || '…'}</Text>
        <Text selectable style={[styles.votdRef, { textAlign: ar ? 'right' : 'left' }]}>{vRef}</Text>
        <View style={[styles.votdBtns, { flexDirection: row }]}>
          <Pill icon="book" label={t('read')} onPress={() => openPassage(votd.book, votd.chapter, votd.verse)} />
          <Pill icon="sparkles" label={t('explain')} onPress={() => router.push({ pathname: '/verse/[book]/[chapter]/[verse]', params: { book: votd.book, chapter: String(votd.chapter), verse: String(votd.verse) } })} />
          <Pill icon="share" label={t('share')} onPress={() => router.push({ pathname: '/share', params: { book: votd.book, chapter: String(votd.chapter), verse: String(votd.verse) } })} />
          <Pill icon="pray" label={t('reflectToday')} onPress={() => askHelper(translate(readLang, 'reflectQ', { b: bookById(votd.book)?.[readLang] || votd.book, c: votd.chapter, v: votd.verse }), { book: votd.book, chapter: votd.chapter, verse: votd.verse })} />
        </View>
      </View>

      {/* carry on reading */}
      <Card icon="book" title={t('continueRead')} onPress={() => openPassage(history.last.book, history.last.chapter)}>
        <Text style={[styles.big, { color: c.text, textAlign: align }]}>{`${bookById(history.last.book)?.[lang] || history.last.book} ${history.last.chapter}`}</Text>
      </Card>

      {/* reading plan */}
      {planInfo ? (
        <Card icon="plan" title={t('plan')} onPress={() => router.push('/plan')}>
          {planInfo.st.finished ? (
            <Text style={[styles.body, { color: c.tint, textAlign: align }]}>{t('planDone')}</Text>
          ) : (
            <>
              <Text style={[styles.body, { color: c.text, textAlign: align }]}>
                {`${t('dayOf', { d: planInfo.st.today + 1, n: planInfo.st.n })}: ${dayLabel(planInfo.ds[planInfo.st.today], lang, (b) => bookById(b)?.[lang] || b)}`}
              </Text>
              <View style={[styles.bar, { backgroundColor: c.chip }]}>
                <View style={{ height: 6, borderRadius: 3, width: `${planInfo.st.pct}%`, backgroundColor: c.tint, alignSelf: rtl ? 'flex-end' : 'flex-start' }} />
              </View>
              <Text style={[styles.small, { color: c.muted, textAlign: align }]}>{t('progress', { p: planInfo.st.pct })}</Text>
            </>
          )}
        </Card>
      ) : (
        <Card icon="plan" title={t('plan')} onPress={() => router.push('/plan')}>
          <Text style={[styles.body, { color: c.tint, textAlign: align }]}>{t('choosePlan')}</Text>
        </Card>
      )}

      {/* the day's readings */}
      <Card icon="readings" title={t('todaysReadings')} onPress={() => router.push('/readings')} action={lessons.length ? <AiLink icon="sparkles" label={t('explainReadings')} onPress={explainReadings} /> : null}>
        {lessons.length ? (
          lessons.slice(0, 6).map((l, i) => (
            <View key={i} style={[styles.lesson, { flexDirection: row }]}>
              <Text numberOfLines={1} style={[styles.small, styles.flex, { color: c.muted, textAlign: align }]}>{l.head}</Text>
              <Text numberOfLines={1} style={[styles.small, { color: c.text, fontWeight: '600' }]}>{l.ref}</Text>
            </View>
          ))
        ) : (
          <Text style={[styles.small, { color: c.muted, textAlign: align }]}>{day.loading ? t('loading') : t('noReadings')}</Text>
        )}
      </Card>

      {/* saint of the day */}
      {saint.data?.saints?.length ? (
        <Card icon="saint" title={t('saintOfDay')} onPress={() => router.push({ pathname: '/readings', params: { tab: 'syn' } })} action={<AiLink icon="saint" label={t('saintsToday')} onPress={aboutSaints} />}>
          {saint.data.saints.slice(0, 3).map((s, i) => (
            <Text key={i} numberOfLines={2} style={[styles.body, { color: c.text, textAlign: align }]}>{s.title}</Text>
          ))}
        </Card>
      ) : null}

      {/* the Agpeya hour */}
      <Card icon="agpeya" title={t('nowHour')} onPress={() => router.push({ pathname: '/agpeya/[hour]', params: { hour: hourId } })}>
        <Text style={[styles.big, { color: c.text, textAlign: align }]}>{hour?.title || t('agpeya')}</Text>
      </Card>

      {/* listen */}
      {album && track ? (
        <Card
          icon="listen"
          title={playing ? t('nowPlaying') : t('carryOn')}
          onPress={() => router.push('/player')}
          side={
            <Pressable onPress={() => void toggle()} hitSlop={10} accessibilityRole="button" accessibilityLabel={playing ? t('pause') : t('play')}>
              <Icon name={playing ? 'pause' : 'play'} size={28} color={c.tint} />
            </Pressable>
          }>
          <View style={[styles.mediaRow, { flexDirection: row }]}>
            <MediaArt id={album.id} size={52} radius={12} />
            <View style={styles.flex}>
              <Text numberOfLines={1} style={[styles.body, { color: c.text, fontWeight: '700', textAlign: align }]}>{track.title}</Text>
              <Text numberOfLines={1} style={[styles.small, { color: c.muted, textAlign: align }]}>{album.title}</Text>
            </View>
            <View style={styles.sideGap} />
          </View>
        </Card>
      ) : featured ? (
        <Card
          icon="listen"
          title={t('listenNow')}
          onPress={() => router.push({ pathname: '/media/[id]', params: { id: featured.id } })}
          side={
            <Pressable
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('playAll')}
              onPress={async () => {
                const a = await getJSON<MediaAlbum>(`media/${lang}/${encodeURIComponent(featured.id)}.json`);
                if (a) void playAlbum({ id: a.id, title: a.title, by: a.by, lang: a.lang, ui: lang }, a.tracks.map((x) => ({ n: x.n, title: x.title, url: x.url, d: x.d, by: x.by })));
              }}>
              <Icon name="play" size={28} color={c.tint} />
            </Pressable>
          }>
          <View style={[styles.mediaRow, { flexDirection: row }]}>
            <MediaArt id={featured.id} cat={featured.cat} size={52} radius={12} />
            <View style={styles.flex}>
              <Text numberOfLines={1} style={[styles.body, { color: c.text, fontWeight: '700', textAlign: align }]}>{featured.title}</Text>
              <Text numberOfLines={1} style={[styles.small, { color: c.muted, textAlign: align }]}>{featured.by}</Text>
            </View>
            <View style={styles.sideGap} />
          </View>
        </Card>
      ) : null}

      {/* ask */}
      <Pressable onPress={() => router.push('/ask')} accessibilityRole="button" style={({ pressed }) => [styles.ask, { backgroundColor: c.card, borderColor: c.border, flexDirection: row, opacity: pressed ? 0.8 : 1 }]}>
        <Icon name="ask" size={20} color={c.tint} />
        <Text style={[styles.flex, { color: c.muted, fontSize: 16, textAlign: align }]}>{t('askPh')}</Text>
      </Pressable>
    </ScrollView>
  );
}

// `action` (under the text) and `side` (beside it) are buttons of their own, so they sit outside the card's button:
// a button inside a button is invalid on the web, and VoiceOver and TalkBack can't reach it.
function Card({ icon, title, onPress, action, side, children }: { icon: IconName; title: string; onPress: () => void; action?: ReactNode; side?: ReactNode; children: ReactNode }) {
  const c = useTheme();
  const rtl = useLang() === 'ar';
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [styles.cardMain, { opacity: pressed ? 0.85 : 1 }]}>
        <View style={[styles.cardHead, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Icon name={icon} size={17} color={c.tint} />
          <Text style={[styles.cardTitle, { color: c.tint }]}>{title}</Text>
          <View style={styles.flex} />
          <Icon name={rtl ? 'left' : 'right'} size={13} color={c.muted} />
        </View>
        {children}
      </Pressable>
      {action ? <View style={styles.cardAction}>{action}</View> : null}
      {side ? <View style={[styles.cardSide, rtl ? { left: 16 } : { right: 16 }]}>{side}</View> : null}
    </View>
  );
}

// a card's button that asks the helper about it
function AiLink({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const c = useTheme();
  const rtl = useLang() === 'ar';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={6} style={({ pressed }) => [styles.aiLink, { backgroundColor: c.chip, alignSelf: rtl ? 'flex-end' : 'flex-start', flexDirection: rtl ? 'row-reverse' : 'row', opacity: pressed ? 0.7 : 1 }]}>
      <Icon name={icon} size={14} color={c.tint} />
      <Text style={{ color: c.tint, fontSize: 13, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

function Pill({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.pill, { opacity: pressed ? 0.7 : 1 }]}>
      <Icon name={icon} size={15} color="#fff" />
      <Text style={styles.pillText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  aiLink: { alignItems: 'center', gap: 6, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  pad: { paddingHorizontal: 16, paddingBottom: 30, gap: 14 },
  head: { alignItems: 'flex-start', gap: 12 },
  hello: { fontSize: 30, fontWeight: '800' },
  date: { fontSize: 14, marginTop: 2 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20 },
  streakText: { fontSize: 13, marginTop: -6 },
  votd: { borderRadius: 24, padding: 20, overflow: 'hidden', gap: 10 },
  votdHead: { alignItems: 'center', gap: 8 },
  votdLabel: { color: 'rgba(255,255,255,0.9)', fontWeight: '800', fontSize: 13, letterSpacing: 0.4 },
  votdText: { color: '#fff', fontSize: 22, lineHeight: 36 },
  votdRef: { color: 'rgba(255,255,255,0.85)', fontSize: 15, fontWeight: '700' },
  votdBtns: { gap: 8, flexWrap: 'wrap', marginTop: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  pillText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
  cardMain: { padding: 16, gap: 8 },
  cardAction: { paddingHorizontal: 16, paddingBottom: 16 },
  // beside a 52-tall row at the card's bottom: 16 of padding, then (52 - 28) / 2
  cardSide: { position: 'absolute', bottom: 28 },
  sideGap: { width: 28 },
  cardHead: { alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 13, fontWeight: '800', letterSpacing: 0.3 },
  big: { fontSize: 20, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 23 },
  small: { fontSize: 13 },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 2 },
  lesson: { gap: 10, alignItems: 'center' },
  mediaRow: { alignItems: 'center', gap: 12 },
  ask: { alignItems: 'center', gap: 10, padding: 16, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
});
