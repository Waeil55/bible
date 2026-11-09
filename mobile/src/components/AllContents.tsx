// The first page's two ways in: Continue, back to the exact place the reader left, and everything the app holds in
// one view, so nothing has to be looked for. The six main parts are large coloured tiles, the rest small ones.
import { Text } from '@/components/ScaledText';
import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { bookById, loadChapter } from '@/engine';
import { askHelper } from '@/lib/askHelper';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { t as translate } from '@/lib/i18n';
import { cloudConfigured } from '@/lib/config';
import { placeIcon, usePlace } from '@/lib/place';
import { openPassage } from '@/lib/refs';
import { useApp } from '@/lib/store';
import { bibleFont, onParchment } from '@/lib/theme';
import { Icon, type IconName } from './Icon';
import { Parchment } from './Parchment';

const WHITE = '#fff';
const SOFT_WHITE = 'rgba(255,255,255,0.86)';

export function ContinueCard() {
  const theme = useTheme();
  const paper = theme.name === 'classic';
  const c = paper ? onParchment(theme) : theme;
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const row = rtl ? 'row-reverse' : 'row';
  const align = rtl ? 'right' : 'left';
  const ar = useApp((s) => s.prefs.readLang) === 'ar';
  const last = useApp((s) => s.history.last);
  const { reading, other } = usePlace();
  const verse = reading && reading.book === last.book && reading.chapter === last.chapter ? reading.verse : 1;
  const chapter = useAsync(() => loadChapter(last.book, last.chapter), [last.book, last.chapter]);
  const verses = chapter.data?.verses || [];
  const shown = verses[Math.min(verse, verses.length) - 1];
  const words = shown ? shown[ar ? 'ar' : 'en'] : '';
  const part = verses.length ? Math.min(1, verse / verses.length) : 0;
  const name = `${bookById(last.book)?.[lang] || last.book} ${last.chapter}`;

  return (
    <View style={[styles.continue, { borderColor: c.border, backgroundColor: paper ? 'transparent' : c.card }]}>
      {paper ? <Parchment /> : null}
      <Pressable onPress={() => openPassage(last.book, last.chapter, verse > 1 ? verse : null, true)} accessibilityRole="button" accessibilityLabel={`${t('continueRead')}: ${name}`} style={({ pressed }) => [styles.continueMain, { opacity: pressed ? 0.85 : 1 }]}>
        <View style={[styles.line, { flexDirection: row }]}>
          <Icon name="book" size={16} color={c.tint} />
          <Text style={[styles.continueLabel, { color: c.tint }]}>{t('continueRead')}</Text>
          <View style={styles.flex} />
          <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>{verse > 1 ? t('fromVerseN', { n: verse }) : t('fromStart')}</Text>
        </View>
        <Text numberOfLines={1} style={[styles.continueName, { color: c.text, textAlign: align, fontFamily: rtl ? 'Amiri_700Bold' : 'CrimsonPro_600SemiBold' }]}>{name}</Text>
        {words ? <Text numberOfLines={2} style={[styles.continueWords, { color: c.text, textAlign: ar ? 'right' : 'left', writingDirection: ar ? 'rtl' : 'ltr', fontFamily: bibleFont(ar) }]}>{words}</Text> : null}
        <View style={[styles.track, { backgroundColor: c.chip }]}>
          <View style={[styles.fill, { width: `${Math.round(part * 100)}%`, backgroundColor: c.tint, alignSelf: rtl ? 'flex-end' : 'flex-start' }]} />
        </View>
      </Pressable>
      {other ? (
        <Pressable onPress={() => router.push(other.path as Href)} accessibilityRole="button" style={({ pressed }) => [styles.otherPlace, { borderTopColor: c.border, flexDirection: row, opacity: pressed ? 0.7 : 1 }]}>
          <Icon name={placeIcon(other.path)} size={16} color={c.tint} />
          <Text numberOfLines={1} style={[styles.flex, { color: c.text, fontSize: 14, fontWeight: '600', textAlign: align }]}>{other.title}</Text>
          <Icon name={rtl ? 'left' : 'right'} size={13} color={c.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** What each large tile says today, where it has something to say. */
export interface TodayNotes {
  hour?: string;
  saint?: string;
  coptic?: string;
  listening?: string;
}

export function AllContents({ notes }: { notes: TodayNotes }) {
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const row = rtl ? 'row-reverse' : 'row';
  const { width } = useWindowDimensions();
  const last = useApp((s) => s.history.last);
  const readLang = useApp((s) => s.prefs.readLang);
  const saved = useApp((s) => Object.keys(s.marks).length);
  const churchId = useApp((s) => s.prefs.churchId);
  const here = `${bookById(last.book)?.[lang] || last.book} ${last.chapter}`;
  const inner = Math.min(width, 760) - 32;
  const columns = inner >= 560 ? 4 : 3;
  const small = (inner - GAP * (columns - 1)) / columns;
  const lastChapter = { book: last.book, chapter: String(last.chapter) };

  const study: { icon: IconName; label: string; go: () => void; count?: number }[] = [
    { icon: 'sparkles', label: t('explanation'), go: () => router.push({ pathname: '/explain/[book]/[chapter]', params: lastChapter }) },
    { icon: 'library', label: t('library'), go: () => router.push('/library') },
    { icon: 'link', label: t('crossRefs'), go: () => router.push({ pathname: '/study/[book]/[chapter]/[verse]', params: { ...lastChapter, verse: '1', tab: 'refs' } }) },
    { icon: 'word', label: t('wordStudy'), go: () => router.push('/word') },
    { icon: 'topics', label: t('topics'), go: () => router.push('/topics') },
    { icon: 'timeline', label: t('timeline'), go: () => router.push('/timeline') },
    { icon: 'dictionary', label: t('dictionary'), go: () => router.push('/dictionary') },
    { icon: 'plan', label: t('plan'), go: () => router.push('/plan') },
    { icon: 'memorize', label: t('memorize'), go: () => router.push('/memorize') },
    { icon: 'quiz', label: t('quizChapter'), go: () => router.push({ pathname: '/quiz', params: lastChapter }) },
    { icon: 'idea', label: t('summarizeChapter'), go: () => askHelper(translate(readLang, 'summaryQ', { b: bookById(last.book)?.[readLang] || last.book, c: last.chapter }), { book: last.book, chapter: last.chapter }) },
    { icon: 'search', label: t('search'), go: () => router.push('/search') },
    { icon: 'related', label: t('byMeaning'), go: () => router.push({ pathname: '/search', params: { mode: 'meaning' } }) },
    { icon: 'saved', label: t('saved'), go: () => router.push('/saved'), count: saved },
    { icon: 'history', label: t('chats'), go: () => router.push('/chats') },
    { icon: 'download', label: t('offline'), go: () => router.push('/offline') },
  ];
  const church: { icon: IconName; label: string; go: () => void }[] = [
    { icon: 'church', label: t('chMy'), go: () => router.navigate('/church') },
    { icon: 'search', label: t('chDiscoverChurches'), go: () => router.push('/churches') },
    ...(churchId ? [{ icon: 'people' as IconName, label: t('clClasses'), go: () => router.push({ pathname: '/classes', params: { churchId } }) }] : []),
    { icon: 'bell', label: t('chNotifications'), go: () => router.push('/notifications') },
    { icon: 'bookmark', label: t('chSavedPosts'), go: () => router.push('/saved-posts') },
    { icon: 'mail', label: t('chOpenInvite'), go: () => router.push('/invite') },
  ];

  return (
    <View style={styles.all}>
      <Heading>{t('allContents')}</Heading>
      <View style={[styles.tiles, { flexDirection: row }]}>
        <Large wide icon="book" title={t('bible')} note={here} colors={['#6d2410', '#a8491f']} go={() => router.navigate('/bible')} />
        <Large icon="agpeya" title={t('agpeya')} note={notes.hour} colors={['#173a5e', '#2c6a9a']} go={() => router.push('/agpeya')} />
        <Large icon="saint" title={t('synaxarium')} note={notes.saint} colors={['#5a2a66', '#8c4f96']} go={() => router.push({ pathname: '/readings', params: { tab: 'syn' } })} />
        <Large icon="readings" title={t('katameros')} note={notes.coptic} colors={['#0f4f43', '#217a62']} go={() => router.push('/readings')} />
        <Large icon="listen" title={t('listenTab')} note={notes.listening} colors={['#6e470a', '#a1731a']} go={() => router.navigate('/listen')} />
        <Large wide icon="ask" title={t('askBible')} note={t('askBibleNote')} colors={['#1f2f4f', '#3f4f8a']} go={() => router.navigate('/ask')} />
      </View>

      <Heading>{t('studyMore')}</Heading>
      <View style={[styles.tiles, { flexDirection: row }]}>
        {study.map((s) => (
          <Small key={s.label} width={small} {...s} />
        ))}
      </View>

      {cloudConfigured() ? (
        <>
          <Heading>{t('chMy')}</Heading>
          <View style={[styles.tiles, { flexDirection: row }]}>
            {church.map((s) => (
              <Small key={s.label} width={small} {...s} />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

function Heading({ children }: { children: string }) {
  const c = useTheme();
  const rtl = useLang() === 'ar';
  return <Text style={[styles.heading, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{children}</Text>;
}

function Small({ icon, label, go, count, width }: { icon: IconName; label: string; go: () => void; count?: number; width: number }) {
  const c = useTheme();
  const rtl = useLang() === 'ar';
  return (
    <Pressable onPress={go} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.small, { width, backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.75 : 1 }]}>
      <View style={[styles.smallIcon, { backgroundColor: c.chip }]}>
        <Icon name={icon} size={20} color={c.tint} />
      </View>
      <Text numberOfLines={2} style={[styles.smallLabel, { color: c.text }]}>{label}</Text>
      {count ? <Text style={[styles.count, { color: c.dark ? '#18130e' : WHITE, backgroundColor: c.tint }, rtl ? { left: 8 } : { right: 8 }]}>{count}</Text> : null}
    </Pressable>
  );
}

function Large({ icon, title, note, colors, go, wide }: { icon: IconName; title: string; note?: string; colors: [string, string]; go: () => void; wide?: boolean }) {
  const rtl = useLang() === 'ar';
  const align = rtl ? 'right' : 'left';
  return (
    <Pressable onPress={go} accessibilityRole="button" accessibilityLabel={note ? `${title}: ${note}` : title} style={({ pressed }) => [styles.large, wide ? styles.largeWide : styles.largeHalf, { opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] }]}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={[styles.mark, rtl ? { left: -12 } : { right: -12 }]}>
        <Icon name={icon} size={wide ? 104 : 88} color="rgba(255,255,255,0.1)" />
      </View>
      <View style={[styles.largeIcon, { alignSelf: rtl ? 'flex-end' : 'flex-start' }]}>
        <Icon name={icon} size={19} color={WHITE} />
      </View>
      <View style={styles.flex} />
      <Text numberOfLines={1} style={[styles.largeTitle, { textAlign: align }]}>{title}</Text>
      {note ? <Text numberOfLines={1} style={[styles.largeNote, { textAlign: align }]}>{note}</Text> : null}
    </Pressable>
  );
}

const GAP = 10;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  line: { alignItems: 'center', gap: 7 },
  continue: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  continueMain: { padding: 18, gap: 6 },
  continueLabel: { fontSize: 13, fontWeight: '800' },
  continueName: { fontSize: 30, lineHeight: 44 },
  continueWords: { fontSize: 17, lineHeight: 30 },
  track: { height: 5, borderRadius: 3, overflow: 'hidden', marginTop: 8 },
  fill: { height: 5, borderRadius: 3 },
  otherPlace: { alignItems: 'center', gap: 9, paddingHorizontal: 18, paddingVertical: 13, borderTopWidth: StyleSheet.hairlineWidth },
  all: { gap: 12 },
  heading: { fontSize: 20, fontWeight: '800', marginTop: 8 },
  tiles: { flexWrap: 'wrap', gap: GAP },
  large: { borderRadius: 22, padding: 14, overflow: 'hidden' },
  largeHalf: { flexBasis: '47%', flexGrow: 1, height: 122 },
  largeWide: { flexBasis: '100%', height: 104 },
  mark: { position: 'absolute', bottom: -14 },
  largeIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  largeTitle: { color: WHITE, fontSize: 18, lineHeight: 26, fontWeight: '800' },
  largeNote: { color: SOFT_WHITE, fontSize: 13, lineHeight: 20 },
  small: { minHeight: 98, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 6 },
  smallIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  smallLabel: { fontSize: 12.5, lineHeight: 17, fontWeight: '600', textAlign: 'center' },
  count: { position: 'absolute', top: 8, minWidth: 20, paddingHorizontal: 5, borderRadius: 10, overflow: 'hidden', fontSize: 11, lineHeight: 20, fontWeight: '800', textAlign: 'center' },
});
