// A reading page's surface: the reading look's page colour and paper (parchment, a soft book page, or plain), with
// everything on it drawn in the reading look's colours (useTheme gives them inside), and its font, spacing and margins
// at hand for the text (useReadingLook). The look itself comes from the settings (lib/look.ts).
import { NotoNaskhArabic_700Bold } from '@expo-google-fonts/noto-naskh-arabic/700Bold';
import * as Font from 'expo-font';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ThemeOverride, useAppTheme, useAsync } from '../lib/hooks';
import { BOLD_ARABIC, fontFamily, resolveLook, type Look, type LookPrefs } from '../lib/look';
import { useApp } from '../lib/store';
import type { Palette } from '../lib/theme';
import { paintWebShellEdge } from '../lib/webShell';
import { Parchment } from './Parchment';

const ReadingLook = createContext<Look | null>(null);

/** The look of the reading page this is on (null: not on one). */
export const useReadingLook = () => useContext(ReadingLook);

const lookPrefs = (p: LookPrefs): LookPrefs => ({
  theme: p.theme, palette: p.palette, readText: p.readText, readBg: p.readBg, readFont: p.readFont, readMargin: p.readMargin, readPaper: p.readPaper, fontScale: p.fontScale, lineSpacing: p.lineSpacing,
});

/** The bold Arabic letters are loaded only for the reader who chooses them. */
export function useBoldArabic(on: boolean): boolean {
  const { data } = useAsync(() => (on && !Font.isLoaded(BOLD_ARABIC) ? Font.loadAsync({ [BOLD_ARABIC]: NotoNaskhArabic_700Bold }).then(() => true, () => false) : Promise.resolve(true)), [on]);
  return !on || Font.isLoaded(BOLD_ARABIC) || data === true;
}

/** The reading look from the settings. */
export function useLook(): Look & { fontsReady: boolean } {
  const app = useAppTheme();
  const theme = useApp((s) => s.prefs.theme);
  const palette = useApp((s) => s.prefs.palette);
  const readText = useApp((s) => s.prefs.readText);
  const readBg = useApp((s) => s.prefs.readBg);
  const readFont = useApp((s) => s.prefs.readFont);
  const readMargin = useApp((s) => s.prefs.readMargin);
  const readPaper = useApp((s) => s.prefs.readPaper);
  const fontScale = useApp((s) => s.prefs.fontScale);
  const lineSpacing = useApp((s) => s.prefs.lineSpacing);
  const look = useMemo(
    () => resolveLook(app, lookPrefs({ theme, palette, readText, readBg, readFont, readMargin, readPaper, fontScale, lineSpacing })),
    [app, theme, palette, readText, readBg, readFont, readMargin, readPaper, fontScale, lineSpacing],
  );
  const fontsReady = useBoldArabic(look.font === 'bold');
  return useMemo(() => ({ ...look, fontsReady }), [look, fontsReady]);
}

/** A reading look's font for some words (until the bold Arabic letters are in, the book's). */
export function lookFont(look: Look & { fontsReady?: boolean }, arabic: boolean, kind: 'bible' | 'prose'): string | undefined {
  const f = fontFamily(look.font, arabic, kind);
  return f === BOLD_ARABIC && look.fontsReady === false ? 'NotoNaskhArabic_500Medium' : f;
}

/** The paper under a reading page's words. */
export function Paper({ look }: { look: Pick<Look, 'paper' | 'c'> }) {
  if (look.paper === 'parchment') return <Parchment />;
  if (look.paper !== 'paper') return null;
  return <BookPage c={look.c} />;
}

/** A soft book page: the page's colour, a little deeper at its edges, as paper under a reading lamp. */
function BookPage({ c }: { c: Palette }) {
  const shade = c.dark ? 'rgba(0, 0, 0, 0.32)' : 'rgba(110, 72, 24, 0.10)';
  const clear = c.dark ? 'rgba(0, 0, 0, 0)' : 'rgba(110, 72, 24, 0)';
  const glow = c.dark ? 'rgba(255, 240, 210, 0.035)' : 'rgba(255, 255, 255, 0.35)';
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={[shade, clear, clear, shade]} locations={[0, 0.12, 0.88, 1]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[shade, clear, glow, clear, shade]} locations={[0, 0.08, 0.5, 0.92, 1]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** Gives what is inside a reading look's colours and settings, without drawing anything. */
export function ReadingProvider({ look, children }: { look: Look; children: ReactNode }) {
  return (
    <ReadingLook value={look}>
      <ThemeOverride value={look.c}>{children}</ThemeOverride>
    </ReadingLook>
  );
}

/**
 * A reading page: its paper behind, its look given to all on it. `screen`: it fills the screen, so on the web the page
 * around the app takes its edge colour while it shows.
 */
export function ReadingSurface({ children, style, look: given, screen }: { children: ReactNode; style?: StyleProp<ViewStyle>; look?: Look; screen?: boolean }) {
  const own = useLook();
  const look = given ?? own;
  const app = useAppTheme();
  const edge = look.edge !== app.bg ? look.edge : null;
  useFocusEffect(
    useCallback(() => {
      if (!screen || !edge) return undefined;
      paintWebShellEdge(edge);
      return () => paintWebShellEdge(null);
    }, [screen, edge]),
  );
  return (
    <ReadingProvider look={look}>
      <View style={[styles.flex, { backgroundColor: look.c.bg }, style]}>
        <Paper look={look} />
        {children}
      </View>
    </ReadingProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
