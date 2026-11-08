import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useColorScheme } from 'react-native';

import { t as translate, type StringKey } from './i18n';
import { useApp } from './store';
import { themePalette } from './look';
import type { Palette } from './theme';
import type { Lang } from './types';

/**
 * The colours a part of the screen is drawn in. A reading page (components/Reading.tsx) gives what is on it the
 * reading look's colours, which can be the reader's own.
 */
export const ThemeOverride = createContext<Palette | null>(null);

/** The theme chosen in the settings (not a reading page's own colours). */
export function useAppTheme(): Palette {
  const theme = useApp((s) => s.prefs.theme);
  const palette = useApp((s) => s.prefs.palette);
  const scheme = useColorScheme();
  return themePalette({ theme, palette }, scheme === 'dark');
}

export function useTheme(): Palette {
  const over = useContext(ThemeOverride);
  const app = useAppTheme();
  return over ?? app;
}

export function useLang(): Lang {
  return useApp((s) => s.prefs.uiLang);
}

export function useT() {
  const lang = useLang();
  return useCallback((key: StringKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
}

export interface AsyncState<T> {
  data: T | null;
  error: Error | null;
  loading: boolean;
  reload: () => void;
}

/**
 * Runs an async loader when its deps (plain values) change; keeps only the latest result.
 * While a new load runs, the previous data stays available so screens do not flash.
 */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [tick, setTick] = useState(0);
  const key = JSON.stringify([...deps, tick]);
  const [result, setResult] = useState<{ key: string | null; data: T | null; error: Error | null }>({ key: null, data: null, error: null });
  useEffect(() => {
    let live = true;
    load().then(
      (data) => live && setResult({ key, data, error: null }),
      (e: unknown) => live && setResult((r) => ({ key, data: r.data, error: e instanceof Error ? e : new Error(String(e)) })),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const reload = useCallback(() => setTick((x) => x + 1), []);
  const current = result.key === key;
  return { data: result.data, error: current ? result.error : null, loading: !current, reload };
}

/** Calls `reload` whenever the screen comes back into view (after a screen opened from it closes), not on the first view. */
export function useReloadOnReturn(reload: () => void) {
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) first.current = false;
      else reload();
    }, [reload]),
  );
}
