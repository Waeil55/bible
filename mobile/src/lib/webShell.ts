// Web only: the page around the app (tools/web-shell.js) keeps the colours of the reader's theme, so nothing the app
// leaves uncovered can show another colour.
import { Platform } from 'react-native';

export function paintWebShell(bg: string, dark: boolean) {
  if (Platform.OS !== 'web') return;
  const root = document.documentElement;
  root.style.setProperty('--shell', bg);
  root.style.colorScheme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
}
