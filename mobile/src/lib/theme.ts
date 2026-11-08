// The themes: the website's three (classic parchment, light, dark) and a dozen more, light and dark. A theme gives its
// main colours; what lies on them (borders, soft chips, the highlights, the word being read aloud) is worked out from
// those so it always reads (lib/colors.ts). The reader can also lay their own text and page colours over any theme
// (lib/look.ts).
import { contrast, fillFor, luminance, over, rgba } from './colors';

export const LIGHT_THEMES = ['classic', 'light', 'sepia', 'coptic', 'sage', 'ocean', 'rose', 'contrast'] as const;
export const DARK_THEMES = ['dark', 'night', 'oled', 'slate', 'forest', 'icon', 'contrastDark'] as const;
export type ThemeName = (typeof LIGHT_THEMES)[number] | (typeof DARK_THEMES)[number];
export const THEME_NAMES: ThemeName[] = [...LIGHT_THEMES, ...DARK_THEMES];
/** The four the first versions of the app knew: what is kept in prefs.theme, so an older copy of the app always finds its theme. */
export type BaseTheme = 'classic' | 'light' | 'dark';

export interface Palette {
  name: ThemeName;
  dark: boolean;
  bg: string;        // page
  card: string;      // grouped rows, cards
  text: string;
  muted: string;
  tint: string;      // accent (buttons, active tab, links)
  gold: string;      // ornaments
  border: string;
  verseNum: string;
  chip: string;      // soft fill behind tint-coloured words
  highlight: Record<string, string>;
  /** behind the word being read aloud */
  now: string;
}

export const HIGHLIGHT_COLORS = ['yellow', 'green', 'blue', 'pink'] as const;
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number];
const HL_BASE: Record<HighlightColor, string> = { yellow: '#facc15', green: '#4ade80', blue: '#60a5fa', pink: '#f472b6' };
const HL_LIGHT = { yellow: 'rgba(250, 204, 21, 0.38)', green: 'rgba(74, 222, 128, 0.32)', blue: 'rgba(96, 165, 250, 0.32)', pink: 'rgba(244, 114, 182, 0.32)' };
const HL_DARK = { yellow: 'rgba(250, 204, 21, 0.28)', green: 'rgba(74, 222, 128, 0.24)', blue: 'rgba(96, 165, 250, 0.26)', pink: 'rgba(244, 114, 182, 0.26)' };

/** The text colour on a tint-filled button. */
export const onTint = (c: Pick<Palette, 'dark'>) => (c.dark ? '#18130e' : '#ffffff');

/** Highlights as strong as they can be while the text still reads through them. */
export function highlightsFor(bg: string, text: string, dark: boolean): Record<string, string> {
  const prefer: Record<HighlightColor, number> = dark ? { yellow: 0.28, green: 0.24, blue: 0.26, pink: 0.26 } : { yellow: 0.38, green: 0.32, blue: 0.32, pink: 0.32 };
  return Object.fromEntries(HIGHLIGHT_COLORS.map((h) => [h, fillFor(bg, text, HL_BASE[h], prefer[h])]));
}

/** The soft fill behind tint-coloured words (chips, the verse being read): the tint, faint, with the tint still reading on it. */
export function chipFor(bg: string, tint: string, dark: boolean): string {
  const f = fillFor(bg, tint, tint, dark ? 0.16 : 0.1, 4.5, 0.05);
  if (contrast(tint, over(f, bg)) >= 4.5) return f;
  // a page on which the tint only just reads (white on mid blue): a shade the other way, which only adds to it
  return rgba(contrast(tint, '#000000') > contrast(tint, '#ffffff') ? '#000000' : '#ffffff', 0.12);
}

/**
 * Behind the word being read aloud, which sits on the verse being read (the chip): gold, as strong as the text allows.
 * On a page near gold already (the parchment, a yellow page of the reader's own) gold would not show: amber, deeper
 * amber, then a plain shade.
 */
export function nowFor(bg: string, text: string, chip: string, dark: boolean): string {
  const base = over(chip, bg);
  const prefer = dark ? 0.42 : 0.6;
  const shade = dark ? '#ffffff' : '#000000';
  for (const colour of dark ? ['#d6b45a', '#f0a020', '#7cb6ff', shade] : ['#e9c46a', '#e0901a', '#c97a10', shade]) {
    const f = fillFor(base, text, colour, prefer);
    const mark = over(f, base);
    // a marker: deeper than a light page, brighter than a dark one (a paler patch reads as a hole, not a mark)
    const marks = dark ? luminance(mark) > luminance(base) : luminance(mark) < luminance(base);
    if (marks && contrast(mark, base) >= 1.15 && contrast(text, mark) >= 4.5) return f;
  }
  // a shade away from the text: it only adds to the text's contrast, and shows on any page
  return rgba(contrast(text, '#000000') > contrast(text, '#ffffff') ? '#000000' : '#ffffff', 0.3);
}

type Main = Omit<Palette, 'border' | 'chip' | 'highlight' | 'now'> & Partial<Pick<Palette, 'border' | 'chip' | 'highlight'>>;

/** A theme from its main colours; the rest follows from them. */
export function makePalette(p: Main): Palette {
  const chip = p.chip ?? chipFor(p.bg, p.tint, p.dark);
  return {
    ...p,
    border: p.border ?? rgba(p.text, p.dark ? 0.15 : 0.13),
    chip,
    highlight: p.highlight ?? highlightsFor(p.bg, p.text, p.dark),
    now: nowFor(p.bg, p.text, chip, p.dark),
  };
}

export const THEMES: Record<ThemeName, Palette> = {
  // the website's three
  classic: makePalette({
    name: 'classic', dark: false, bg: '#f4ecdc', card: '#fbf6ec', text: '#2b1d0e', muted: '#75654f', tint: '#7a2e12', gold: '#a87b22',
    border: 'rgba(43, 29, 14, 0.12)', verseNum: '#a3561a', chip: 'rgba(122, 46, 18, 0.08)', highlight: HL_LIGHT,
  }),
  light: makePalette({
    name: 'light', dark: false, bg: '#ffffff', card: '#f4f4f6', text: '#16130f', muted: '#6b6459', tint: '#8a3a16', gold: '#a37a26',
    border: 'rgba(0, 0, 0, 0.1)', verseNum: '#a3561a', chip: 'rgba(138, 58, 22, 0.08)', highlight: HL_LIGHT,
  }),
  dark: makePalette({
    name: 'dark', dark: true, bg: '#18130e', card: '#231c15', text: '#efe4cf', muted: '#a8977c', tint: '#e0a458', gold: '#d6b45a',
    border: 'rgba(255, 240, 210, 0.12)', verseNum: '#e0a458', chip: 'rgba(224, 164, 88, 0.12)', highlight: HL_DARK,
  }),
  // light
  sepia: makePalette({ name: 'sepia', dark: false, bg: '#f2e5cb', card: '#f9f0de', text: '#3b2a17', muted: '#6b573d', tint: '#8b4513', gold: '#94681f', verseNum: '#9c4a22' }),
  coptic: makePalette({ name: 'coptic', dark: false, bg: '#f8f0dc', card: '#fdf8eb', text: '#2a1408', muted: '#6b5236', tint: '#9b1c1c', gold: '#9a7414', verseNum: '#a8201c' }),
  sage: makePalette({ name: 'sage', dark: false, bg: '#edf3e8', card: '#f7faf4', text: '#1e2a1e', muted: '#536253', tint: '#2d6a3e', gold: '#7a6a1f', verseNum: '#3a7548' }),
  ocean: makePalette({ name: 'ocean', dark: false, bg: '#e9f1f8', card: '#f6fafd', text: '#0f2233', muted: '#4a6073', tint: '#1d5c8f', gold: '#866818', verseNum: '#2668a0' }),
  rose: makePalette({ name: 'rose', dark: false, bg: '#f9edf0', card: '#fdf7f8', text: '#33161d', muted: '#6d4f57', tint: '#a3324f', gold: '#93672a', verseNum: '#a8395a' }),
  contrast: makePalette({ name: 'contrast', dark: false, bg: '#ffffff', card: '#f0f0f0', text: '#000000', muted: '#333333', tint: '#0037a8', gold: '#6b5000', verseNum: '#a3001b', border: 'rgba(0, 0, 0, 0.45)' }),
  // dark
  night: makePalette({ name: 'night', dark: true, bg: '#0f1726', card: '#18233a', text: '#e3e9f4', muted: '#9aa8c0', tint: '#8fb8ff', gold: '#d9bd6a', verseNum: '#f0b860' }),
  oled: makePalette({ name: 'oled', dark: true, bg: '#000000', card: '#121212', text: '#e8e2d6', muted: '#9a948a', tint: '#e0a458', gold: '#d6b45a', verseNum: '#e0a458' }),
  slate: makePalette({ name: 'slate', dark: true, bg: '#1e2329', card: '#282e36', text: '#e6e9ed', muted: '#a0a9b4', tint: '#7fc4d6', gold: '#d0b46a', verseNum: '#9fd3c7' }),
  forest: makePalette({ name: 'forest', dark: true, bg: '#121a14', card: '#1b261e', text: '#e3eadf', muted: '#9db09f', tint: '#8fd19e', gold: '#d4bc6a', verseNum: '#c9d98a' }),
  icon: makePalette({ name: 'icon', dark: true, bg: '#220e10', card: '#311719', text: '#f3e6cf', muted: '#c4a88a', tint: '#e8bb50', gold: '#e8bb50', verseNum: '#f39478' }),
  contrastDark: makePalette({ name: 'contrastDark', dark: true, bg: '#000000', card: '#161616', text: '#ffffff', muted: '#d4d4d4', tint: '#ffd400', gold: '#ffd400', verseNum: '#5ee0ff', border: 'rgba(255, 255, 255, 0.5)' }),
};

/** A theme name from saved settings, or null when this copy of the app does not know it. */
export const knownTheme = (name: unknown): ThemeName | null => (typeof name === 'string' && (THEME_NAMES as string[]).includes(name) ? (name as ThemeName) : null);

/** The base theme (prefs.theme) that stands for a theme in older copies of the app. */
export const baseOf = (name: ThemeName): BaseTheme => (name === 'classic' || name === 'light' || name === 'dark' ? name : THEMES[name].dark ? 'dark' : 'light');

/**
 * The font of Bible text, wherever it shows. In Arabic a plain book hand: Amiri stacks letters on each other and keeps
 * its dots small, which suits a title (headings keep it) and slows the reading of a chapter. A step heavier than regular,
 * so the letters hold on the parchment.
 */
export const bibleFont = (arabic: boolean) => (arabic ? 'NotoNaskhArabic_500Medium' : 'CrimsonPro_400Regular');

/** The parchment behind the reader in the classic theme (components/Parchment.tsx): its middle, and its edges as shown. */
export const PARCHMENT = { middle: '#f1d29c', edge: '#d29a50' };

/**
 * The classic theme for what stands on the parchment, which is darker than the theme's plain page: the theme's soft
 * browns and its highlights would fade into it.
 */
export const onParchment = (c: Palette): Palette => {
  const chip = 'rgba(122, 46, 18, 0.13)';
  return {
    ...c,
    bg: PARCHMENT.middle,
    muted: '#5c4a33',
    gold: '#80530f',
    verseNum: c.tint,
    border: 'rgba(43, 29, 14, 0.22)',
    chip,
    highlight: { yellow: 'rgba(255, 233, 70, 0.6)', green: 'rgba(74, 200, 110, 0.38)', blue: 'rgba(80, 150, 240, 0.36)', pink: 'rgba(240, 90, 160, 0.34)' },
    now: nowFor(PARCHMENT.middle, c.text, chip, false),
  };
};

/** How far apart two colours read (for the tests and the reader's own colours). */
export { contrast };

export const FONTS = {
  arabic: { fontFamily: undefined as string | undefined },
};
