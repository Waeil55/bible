// Web only: the page around the app (tools/web-shell.js) keeps the colours of the reader's theme, so nothing the app
// leaves uncovered can show another colour.
import { Platform } from 'react-native';

let page: { bg: string; dark: boolean } | null = null;
let edge: string | null = null;

function paint() {
  if (Platform.OS !== 'web' || !page) return;
  const bg = edge ?? page.bg;
  const root = document.documentElement;
  root.style.setProperty('--shell', bg);
  root.style.colorScheme = page.dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
}

export function paintWebShell(bg: string, dark: boolean) {
  page = { bg, dark };
  paint();
}

/** While a picture covers the screen: the colour of its edges, so a strip around it would not stand out. null: back to the theme. */
export function paintWebShellEdge(colour: string | null) {
  edge = colour;
  paint();
}
