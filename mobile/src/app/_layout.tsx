import { Amiri_400Regular } from '@expo-google-fonts/amiri/400Regular';
import { Amiri_700Bold } from '@expo-google-fonts/amiri/700Bold';
import { CrimsonPro_400Regular } from '@expo-google-fonts/crimson-pro/400Regular';
import { CrimsonPro_600SemiBold } from '@expo-google-fonts/crimson-pro/600SemiBold';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import 'react-native-reanimated';

import { AskFab } from '@/components/AskFab';
import { ErrorView } from '@/components/ui';
import { boot } from '@/engine';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { loadState, useApp } from '@/lib/store';
import { loadResume } from '@/lib/player';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = { anchor: '(tabs)' };

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Amiri_400Regular, Amiri_700Bold, CrimsonPro_400Regular, CrimsonPro_600SemiBold });
  const ready = useApp((s) => s.ready);
  const [dataError, setDataError] = useState<Error | null>(null);
  const [dataReady, setDataReady] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    void loadState();
    // what was playing last time, ready to carry on (not started)
    void loadResume();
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
  return <Nav />;
}

function Boot({ error, retry }: { error: Error; retry: () => void }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center' }}>
      <ErrorView error={error} onRetry={retry} />
    </View>
  );
}

function Nav() {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const navTheme = useMemo(() => {
    const base = c.dark ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, primary: c.tint, background: c.bg, card: c.card, text: c.text, border: c.border } };
  }, [c]);
  const header = { headerStyle: { backgroundColor: c.bg }, headerTintColor: c.tint, headerTitleStyle: { color: c.text }, headerShadowVisible: false, headerBackButtonDisplayMode: 'minimal' as const, headerTitleAlign: rtl ? ('center' as const) : ('left' as const) };
  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      <Stack screenOptions={header}>
        {/* (the title is what the back button of the next screen says) */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t('appName') }} />
        <Stack.Screen name="books" options={{ presentation: 'modal', title: t('books') }} />
        <Stack.Screen name="verse/[book]/[chapter]/[verse]" options={{ title: t('explanation') }} />
        <Stack.Screen name="explain/[book]/[chapter]" options={{ title: t('explanation') }} />
        <Stack.Screen name="share" options={{ presentation: 'modal', title: t('shareVerse') }} />
        <Stack.Screen name="readings" options={{ title: t('readings') }} />
        <Stack.Screen name="agpeya/index" options={{ title: t('agpeya') }} />
        <Stack.Screen name="agpeya/[hour]" options={{ title: t('agpeya') }} />
        <Stack.Screen name="search" options={{ title: t('search') }} />
        <Stack.Screen name="saved" options={{ title: t('saved') }} />
        <Stack.Screen name="plan" options={{ title: t('plan') }} />
        <Stack.Screen name="library/index" options={{ title: t('library') }} />
        <Stack.Screen name="library/[id]/index" options={{ title: t('library') }} />
        <Stack.Screen name="library/[id]/[n]" options={{ title: t('library') }} />
        <Stack.Screen name="dictionary/index" options={{ title: t('dictionary') }} />
        <Stack.Screen name="dictionary/[id]" options={{ title: t('dictionary') }} />
        <Stack.Screen name="settings" options={{ title: t('settings') }} />
        <Stack.Screen name="profile" options={{ title: t('profile') }} />
        <Stack.Screen name="login" options={{ presentation: 'modal', title: t('signIn') }} />
        <Stack.Screen name="about" options={{ title: t('about') }} />
        <Stack.Screen name="media/[id]" options={{ title: t('media') }} />
        <Stack.Screen name="player" options={{ presentation: 'modal', title: t('nowPlaying') }} />
        <Stack.Screen name="offline" options={{ title: t('offline') }} />
        <Stack.Screen name="chats" options={{ title: t('chats') }} />
        <Stack.Screen name="helper" options={{ presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="versions" options={{ presentation: 'modal', title: t('versions') }} />
        <Stack.Screen name="+not-found" options={{ title: '' }} />
      </Stack>
      {/* the Ask button on every page */}
      <AskFab />
    </ThemeProvider>
  );
}
