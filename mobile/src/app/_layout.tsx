import { Amiri_400Regular } from '@expo-google-fonts/amiri/400Regular';
import { Amiri_700Bold } from '@expo-google-fonts/amiri/700Bold';
import { CrimsonPro_400Regular } from '@expo-google-fonts/crimson-pro/400Regular';
import { CrimsonPro_600SemiBold } from '@expo-google-fonts/crimson-pro/600SemiBold';
import { NotoNaskhArabic_500Medium } from '@expo-google-fonts/noto-naskh-arabic/500Medium';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useGlobalSearchParams, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import 'react-native-reanimated';

import { AskFab } from '@/components/AskFab';
import { FirstRun } from '@/components/FirstRun';
import { ListenFab } from '@/components/ListenFab';
import { PagePlayer } from '@/components/MiniPlayer';
import { PushTaps } from '@/components/PushTaps';
import { installWebAlerts, WebAlerts } from '@/components/WebAlerts';
import { CloseButton, ErrorView } from '@/components/ui';
import { bookById, boot, loadChapter, wakeHelper } from '@/engine';
import { CONFIG } from '@/lib/config';
import { useAiChoice } from '@/lib/consent';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { useWholePage } from '@/lib/page';
import { loadPlace, rememberPage } from '@/lib/place';
import { flushSaved, loadState, useApp } from '@/lib/store';
import { loadResume } from '@/lib/player';
import { paintWebShell } from '@/lib/webShell';
import { verseOfTheDay } from '@/lib/votd';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = { anchor: '(tabs)' };

// the X in the header of every screen shown over another (iPhone shows no back button there)
const headerClose = () => <CloseButton style={Platform.OS === 'web' ? { marginHorizontal: 14 } : undefined} />;

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
installWebAlerts();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Amiri_400Regular, Amiri_700Bold, CrimsonPro_400Regular, CrimsonPro_600SemiBold, NotoNaskhArabic_500Medium });
  const ready = useApp((s) => s.ready);
  const setupComplete = useApp((s) => s.prefs.setupComplete);
  const [dataError, setDataError] = useState<Error | null>(null);
  const [dataReady, setDataReady] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    void loadState();
    void loadPlace();
    // what was playing last time, ready to carry on (not started)
    void loadResume();
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') void flushSaved().catch((error: unknown) => console.error('Saving app settings failed:', error));
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    boot().then(
      () => setDataReady(true),
      (e: unknown) => setDataError(e instanceof Error ? e : new Error(String(e))),
    );
  }, [attempt]);

  const shown = (fontsLoaded || fontError) && ready && (dataReady || dataError);
  useEffect(() => {
    if (shown) void SplashScreen.hideAsync().catch(() => undefined);
  }, [shown]);

  if (!shown) return null;
  if (!dataReady && dataError) return <Boot error={dataError} retry={() => {
        setDataError(null);
        setAttempt((a) => a + 1);
      }} />;
  return setupComplete ? <Nav /> : <FirstRun />;
}

function Boot({ error, retry }: { error: Error; retry: () => void }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center' }}>
      <ErrorView error={error} onRetry={retry} />
    </View>
  );
}

/**
 * Keeps the last page read other than the Bible, for the Continue card. (On its own: the title changes at every chapter
 * turned, and the navigator need not draw again for it.)
 */
function KeepLastPage() {
  const pathname = usePathname();
  const { tab, lang: bookLang, author } = useGlobalSearchParams<{ tab?: string; lang?: string; author?: string }>();
  const pageTitle = useWholePage()?.title;
  useEffect(() => {
    if (!pageTitle) return;
    const query = Object.entries({ tab, lang: bookLang, author }).filter(([, v]) => typeof v === 'string' && v).map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`).join('&');
    rememberPage(query ? `${pathname}?${query}` : pathname, pageTitle);
  }, [pathname, pageTitle, tab, bookLang, author]);
  return null;
}

function Nav() {
  const c = useTheme();
  useEffect(() => paintWebShell(c.bg, c.dark), [c.bg, c.dark]);
  const t = useT();
  const rtl = useLang() === 'ar';
  const readLang = useApp((s) => s.prefs.readLang);
  const uiFontScale = useApp((s) => Math.min(1.5, Math.max(0.9, s.prefs.uiFontScale || 1.15)));
  useEffect(() => {
    if (Platform.OS !== 'ios' || !CONFIG.widgets) return;
    let active = true;
    const refreshWidget = async () => {
      const { default: widget } = await import('@/widgets/DailyVerseWidget');
      const entries = await Promise.all(
        Array.from({ length: 7 }, async (_, offset) => {
          const date = new Date();
          date.setHours(0, 0, 0, 0);
          date.setDate(date.getDate() + offset);
          const ref = verseOfTheDay(date);
          try {
            const chapter = await loadChapter(ref.book, ref.chapter);
            const verse = chapter?.verses[ref.verse - 1]?.[readLang];
            if (!verse) return null;
            return {
              date: offset === 0 ? new Date() : date,
              props: { verse, reference: `${bookById(ref.book)?.[readLang] || ref.book} ${ref.chapter}:${ref.verse}` },
            };
          } catch {
            return null;
          }
        }),
      );
      if (!active) return;
      const timeline = entries.filter((entry): entry is NonNullable<typeof entry> => entry !== null);
      if (timeline.length) await widget.updateTimeline(timeline);
    };
    void refreshWidget().catch((error: unknown) => console.error('Updating the daily verse widget failed:', error));
    return () => {
      active = false;
    };
  }, [readLang]);
  // the helper server wakes while the reader is still reading, so the first answer does not wait for it
  const aiChoice = useAiChoice();
  useEffect(() => {
    if (aiChoice !== 'yes') return;
    wakeHelper();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') wakeHelper();
    });
    return () => sub.remove();
  }, [aiChoice]);
  const navTheme = useMemo(() => {
    const base = c.dark ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, primary: c.tint, background: c.bg, card: c.card, text: c.text, border: c.border } };
  }, [c]);
  // a screen shown over another: its X on the closing side (the right, or the left in Arabic), and no back arrow
  const over = rtl ? { presentation: 'modal' as const, headerBackVisible: false, headerLeft: headerClose } : { presentation: 'modal' as const, headerBackVisible: false, headerRight: headerClose };
  const header = { headerStyle: { backgroundColor: c.bg }, headerTintColor: c.tint, headerTitleStyle: { color: c.text, fontSize: 17 * uiFontScale }, headerShadowVisible: false, headerBackButtonDisplayMode: 'minimal' as const, headerTitleAlign: rtl ? ('center' as const) : ('left' as const) };
  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      <KeepLastPage />
      <PushTaps />
      <Stack screenOptions={header}>
        {/* (the title is what the back button of the next screen says) */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t('appName') }} />
        <Stack.Screen name="books" options={{ ...over, title: t('books') }} />
        <Stack.Screen name="verse/[book]/[chapter]/[verse]" options={{ title: t('explanation') }} />
        <Stack.Screen name="study/[book]/[chapter]/[verse]" options={{ title: t('studyVerse') }} />
        <Stack.Screen name="word/index" options={{ title: t('wordStudy') }} />
        <Stack.Screen name="word/[id]" options={{ title: t('wordStudy') }} />
        <Stack.Screen name="topics/index" options={{ title: t('topics') }} />
        <Stack.Screen name="topics/[n]" options={{ title: t('topics') }} />
        <Stack.Screen name="timeline" options={{ title: t('timeline') }} />
        <Stack.Screen name="explain/[book]/[chapter]" options={{ title: t('explanation') }} />
        <Stack.Screen name="share" options={{ ...over, title: t('shareVerse') }} />
        <Stack.Screen name="readings" options={{ title: t('readings') }} />
        <Stack.Screen name="agpeya/index" options={{ title: t('agpeya') }} />
        <Stack.Screen name="agpeya/[hour]" options={{ title: t('agpeya') }} />
        <Stack.Screen name="search" options={{ title: t('search') }} />
        <Stack.Screen name="reading" options={{ title: t('lookTitle') }} />
        <Stack.Screen name="saved" options={{ title: t('saved') }} />
        <Stack.Screen name="plan" options={{ title: t('plan') }} />
        <Stack.Screen name="library/index" options={{ title: t('library') }} />
        <Stack.Screen name="library/[id]/index" options={{ title: t('library') }} />
        <Stack.Screen name="library/[id]/[n]" options={{ title: t('library') }} />
        <Stack.Screen name="dictionary/index" options={{ title: t('dictionary') }} />
        <Stack.Screen name="dictionary/[id]" options={{ title: t('dictionary') }} />
        <Stack.Screen name="settings" options={{ title: t('settings') }} />
        <Stack.Screen name="profile" options={{ title: t('profile') }} />
        <Stack.Screen name="login" options={{ ...over, title: t('signIn') }} />
        <Stack.Screen name="about" options={{ title: t('about') }} />
        <Stack.Screen name="media/[id]" options={{ title: t('media') }} />
        <Stack.Screen name="player" options={{ ...over, title: t('nowPlaying') }} />
        <Stack.Screen name="offline" options={{ title: t('offline') }} />
        <Stack.Screen name="chats" options={{ title: t('chats') }} />
        <Stack.Screen name="quiz" options={{ title: t('quizChapter') }} />
        <Stack.Screen name="verses" options={{ title: t('relatedVerses') }} />
        <Stack.Screen name="memorize" options={{ title: t('memorize') }} />
        <Stack.Screen name="helper" options={{ presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="versions" options={{ ...over, title: t('versions') }} />
        {/* the church network (Task1): lib/church.ts */}
        <Stack.Screen name="church/[id]" options={{ title: '' }} />
        <Stack.Screen name="churches" options={{ title: t('chDiscover') }} />
        <Stack.Screen name="post/[id]" options={{ title: t('chPost') }} />
        <Stack.Screen name="compose" options={{ ...over, title: t('chNew') }} />
        <Stack.Screen name="video" options={{ title: t('chVideo') }} />
        <Stack.Screen name="notifications" options={{ title: t('chNotifications') }} />
        <Stack.Screen name="saved-posts" options={{ title: t('chSavedPosts') }} />
        <Stack.Screen name="invite" options={{ ...over, title: t('chOpenInvite') }} />
        <Stack.Screen name="church-admin" options={{ title: t('chAdmin') }} />
        <Stack.Screen name="owner" options={{ title: t('chOwner') }} />
        <Stack.Screen name="owner-churches" options={{ title: t('owChurches') }} />
        <Stack.Screen name="owner-people" options={{ title: t('owPeople') }} />
        <Stack.Screen name="owner-person" options={{ title: t('owPersonPage') }} />
        <Stack.Screen name="owner-settings" options={{ title: t('owSettings') }} />
        <Stack.Screen name="owner-log" options={{ title: t('owLog') }} />
        <Stack.Screen name="request-church" options={{ ...over, title: t('chRequest') }} />
        <Stack.Screen name="classes" options={{ title: t('clClasses') }} />
        <Stack.Screen name="class/[id]" options={{ title: t('clClass') }} />
        <Stack.Screen name="class-edit" options={{ ...over, title: t('clNew') }} />
        {/* the classroom (lib/classroom.ts) */}
        <Stack.Screen name="class-study" options={{ title: t('crStudy') }} />
        <Stack.Screen name="class-pick" options={{ ...over, title: t('crChooseStudy') }} />
        <Stack.Screen name="class-challenges" options={{ title: t('crChallenges') }} />
        <Stack.Screen name="class-quiz-edit" options={{ ...over, title: t('crNewChallenge') }} />
        <Stack.Screen name="class-challenge" options={{ title: t('crChallenge') }} />
        <Stack.Screen name="class-exam" options={{ title: t('crExam') }} />
        <Stack.Screen name="class-cards" options={{ title: t('crCards') }} />
        <Stack.Screen name="class-hands" options={{ title: t('crHands') }} />
        <Stack.Screen name="class-feed" options={{ title: t('crFeed') }} />
        <Stack.Screen name="class-board" options={{ title: t('crBoard') }} />
        <Stack.Screen name="report" options={{ ...over, title: t('chReport') }} />
        <Stack.Screen name="+not-found" options={{ title: '' }} />
      </Stack>
      {/* the Ask button on every page, and Listen above it on the pages made to be read */}
      <AskFab />
      <ListenFab />
      {/* what plays (a chapter, a text read aloud, a hymn), on the pages that are not tabs */}
      <PagePlayer />
      {/* on the web: the iPhone's alerts and action sheets (components/WebAlerts.tsx) */}
      <WebAlerts />
    </ThemeProvider>
  );
}
