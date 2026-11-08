// The reading look: the colours, font, size, spacing, margins and paper of the pages one reads (the Bible, the
// explanations, the Agpeya, the library's books). It starts from the theme; the reader may lay their own text and page
// colours over it, and then every accent (verse numbers, links, highlights, the word being read aloud) is worked out
// again so it stays readable on those colours. A reading style sets all of it at once.
import { contrast, ensureContrast, isDark, mix, normalHex, rgba } from './colors';
import { baseOf, chipFor, highlightsFor, knownTheme, nowFor, onParchment, PARCHMENT, THEMES, type Palette, type ThemeName } from './theme';

export type PaperKind = 'parchment' | 'paper' | 'plain';
export type PaperPref = 'auto' | PaperKind;
export const PAPERS: PaperPref[] = ['auto', 'parchment', 'paper', 'plain'];
export type FontId = 'book' | 'print' | 'manuscript' | 'modern' | 'bold';
export const FONT_IDS: FontId[] = ['book', 'print', 'manuscript', 'modern', 'bold'];
export type MarginId = 'narrow' | 'normal' | 'wide';
export const MARGIN_IDS: MarginId[] = ['narrow', 'normal', 'wide'];
/** The side margin of the Bible reader's text, and of the other reading pages' text. */
export const MARGINS: Record<MarginId, { reader: number; page: number }> = { narrow: { reader: 4, page: 10 }, normal: { reader: 14, page: 18 }, wide: { reader: 30, page: 34 } };

/** The settings the look is made of (a part of Prefs in lib/store.ts). */
export interface LookPrefs {
  theme: 'classic' | 'light' | 'dark' | 'system' | string;
  /** a theme beyond the first three ('' = prefs.theme says) */
  palette: string;
  readText: string;
  readBg: string;
  readFont: string;
  readMargin: string;
  readPaper: string;
  fontScale: number;
  lineSpacing: number;
}

export interface Look {
  c: Palette;
  paper: PaperKind;
  /** the colour at the screen's edges (the parchment's is darker than its middle) */
  edge: string;
  font: FontId;
  margin: MarginId;
  scale: number;
  spacing: number;
  /** the reader's own colours are on */
  custom: boolean;
}

const oneOf = <T extends string>(list: readonly T[], v: string, def: T): T => ((list as readonly string[]).includes(v) ? (v as T) : def);

/** What the theme setting means now: a theme, or 'system' (light or dark as the phone is). */
export type ThemeChoice = ThemeName | 'system';
export function themeChoice(p: Pick<LookPrefs, 'theme' | 'palette'>): ThemeChoice {
  const extra = knownTheme(p.palette);
  if (extra) return extra;
  if (p.theme === 'system') return 'system';
  return knownTheme(p.theme) ?? 'classic';
}

/** The settings that choose a theme. prefs.theme keeps a theme the first versions knew, for an older copy of the app on the same account. */
export function chooseTheme(name: ThemeChoice): { theme: 'classic' | 'light' | 'dark' | 'system'; palette: string } {
  if (name === 'system') return { theme: 'system', palette: '' };
  const base = baseOf(name);
  return { theme: base, palette: base === name ? '' : name };
}

/** The theme on screen: the one chosen, or light / dark with the phone. */
export function themePalette(p: Pick<LookPrefs, 'theme' | 'palette'>, phoneDark: boolean): Palette {
  const choice = themeChoice(p);
  if (choice === 'system') return phoneDark ? THEMES.dark : THEMES.light;
  return THEMES[choice];
}

/** Text that reads on a page colour: the theme's own when it does, else ink or cream. */
export function textFor(bg: string, preferred: string): string {
  if (contrast(preferred, bg) >= 7) return preferred;
  return isDark(bg) ? '#f2ece0' : '#1c1712';
}

/**
 * A whole palette for the reader's own text and page colours. The accents come from the theme (or, when the page's
 * lightness is the other way round, from the light or dark theme) and are moved until they read on the new page.
 */
export function customPalette(base: Palette, text: string, bg: string): Palette {
  const dark = isDark(bg);
  const src = base.dark === dark ? base : dark ? THEMES.dark : THEMES.light;
  // cards a shade towards the text, or (when the text only just reads on the page) a shade away from it
  const toText = mix(bg, text, dark ? 0.08 : 0.05);
  const card = contrast(text, toText) >= 4.5 ? toText : mix(bg, dark ? '#000000' : '#ffffff', 0.12);
  const accent = (colour: string, min: number) => ensureContrast(colour, bg, min, [card]);
  const tint = accent(src.tint, 4.5);
  const chip = chipFor(bg, tint, dark);
  return {
    name: base.name,
    dark,
    bg,
    card,
    text,
    muted: accent(mix(text, bg, 0.38), 4.5),
    tint,
    gold: accent(src.gold, 3),
    border: rgba(text, dark ? 0.16 : 0.14),
    verseNum: accent(src.verseNum, 4.5),
    chip,
    highlight: highlightsFor(bg, text, dark),
    now: nowFor(bg, text, chip, dark),
  };
}

/** The look of the reading pages, from the theme on screen and the reader's settings. */
export function resolveLook(base: Palette, p: LookPrefs): Look {
  const bg = normalHex(p.readBg);
  const text = normalHex(p.readText);
  const want = oneOf(PAPERS, p.readPaper, 'auto');
  const paperWanted: PaperKind = want === 'auto' ? (base.name === 'classic' && !bg ? 'parchment' : 'plain') : want;
  // the parchment is a picture with its own colour: a page colour of the reader's own takes its place
  const paper: PaperKind = paperWanted === 'parchment' && bg ? 'plain' : paperWanted;
  let c: Palette;
  if (paper === 'parchment') {
    const parchment = onParchment(THEMES.classic);
    c = text ? customPalette(parchment, text, PARCHMENT.middle) : parchment;
  } else if (bg || text) {
    const page = bg || base.bg;
    c = customPalette(base, text || textFor(page, base.text), page);
  } else c = base;
  return {
    c,
    paper,
    edge: paper === 'parchment' ? PARCHMENT.edge : c.bg,
    font: oneOf(FONT_IDS, p.readFont, 'book'),
    margin: oneOf(MARGIN_IDS, p.readMargin, 'normal'),
    scale: p.fontScale > 0 ? p.fontScale : 1,
    spacing: p.lineSpacing > 0 ? p.lineSpacing : 1,
    custom: !!(bg || text),
  };
}

/** Font families each reading font uses (all loaded by the app, but 'bold' Arabic: components/Reading.tsx loads it). */
export const BOLD_ARABIC = 'NotoNaskhArabic_700Bold';

/**
 * The font of a reading page's words. kind 'bible': the Bible's text; 'prose': explanations, prayers, books, which
 * in the book font keep the phone's own letters as they always had.
 */
export function fontFamily(font: FontId, arabic: boolean, kind: 'bible' | 'prose'): string | undefined {
  switch (font) {
    case 'manuscript':
      return 'Amiri_400Regular';
    case 'modern':
      return undefined;
    case 'bold':
      return arabic ? BOLD_ARABIC : 'CrimsonPro_600SemiBold';
    case 'print':
      return arabic ? 'NotoNaskhArabic_500Medium' : 'CrimsonPro_400Regular';
    default:
      return kind === 'bible' ? (arabic ? 'NotoNaskhArabic_500Medium' : 'CrimsonPro_400Regular') : undefined;
  }
}

/**
 * The font of a Bible version in the reader. `own` is the version's usual font (lib/translations.ts fontFor): a
 * version in a script these fonts do not have (Chinese, Hebrew…) keeps it.
 */
export function versionFont(font: FontId, code: string, own: string | undefined): string | undefined {
  if (font === 'book') return own;
  if (code === 'ar') return fontFamily(font, true, 'bible');
  if (own === 'CrimsonPro_400Regular') return fontFamily(font, false, 'bible');
  return own;
}

/** A Bible reading style: the whole look at once. */
export interface ReadingStyle {
  id: string;
  /** the theme it brings; none keeps the reader's */
  theme?: ThemeName;
  /** its own text and page colours; none: the theme's */
  colors?: { text: string; bg: string };
  font: FontId;
  scale: number;
  spacing: number;
  margin: MarginId;
  paper: PaperPref;
}

export const STYLES: ReadingStyle[] = [
  { id: 'classic', theme: 'classic', font: 'book', scale: 1, spacing: 1, margin: 'normal', paper: 'parchment' },
  { id: 'modern', theme: 'light', font: 'modern', scale: 1, spacing: 1.1, margin: 'normal', paper: 'plain' },
  { id: 'night', theme: 'night', font: 'book', scale: 1.05, spacing: 1.1, margin: 'normal', paper: 'plain' },
  { id: 'large', font: 'bold', scale: 1.4, spacing: 1.15, margin: 'narrow', paper: 'auto' },
  { id: 'manuscript', theme: 'coptic', font: 'manuscript', scale: 1.1, spacing: 1.15, margin: 'wide', paper: 'parchment' },
  { id: 'minimal', theme: 'light', colors: { text: '#2e2e2e', bg: '#f7f7f5' }, font: 'modern', scale: 0.95, spacing: 1.3, margin: 'wide', paper: 'plain' },
  { id: 'book', theme: 'sepia', font: 'print', scale: 1, spacing: 1.05, margin: 'wide', paper: 'paper' },
  { id: 'oled', theme: 'oled', font: 'modern', scale: 1.05, spacing: 1.15, margin: 'normal', paper: 'plain' },
  { id: 'icon', theme: 'icon', font: 'manuscript', scale: 1.05, spacing: 1.1, margin: 'normal', paper: 'paper' },
  { id: 'sea', theme: 'ocean', font: 'print', scale: 1, spacing: 1.15, margin: 'normal', paper: 'plain' },
  { id: 'contrast', theme: 'contrastDark', font: 'bold', scale: 1.25, spacing: 1.1, margin: 'narrow', paper: 'plain' },
];

/** The settings a style sets. */
export function styleSettings(s: ReadingStyle): Partial<Omit<LookPrefs, 'theme'>> & { theme?: ReturnType<typeof chooseTheme>['theme'] } {
  return {
    ...(s.theme ? chooseTheme(s.theme) : {}),
    readText: s.colors?.text ?? '',
    readBg: s.colors?.bg ?? '',
    readFont: s.font,
    readMargin: s.margin,
    readPaper: s.paper,
    fontScale: s.scale,
    lineSpacing: s.spacing,
  };
}

/** The reader's settings with a style laid over them (to preview it). */
export const withStyle = (p: LookPrefs, s: ReadingStyle): LookPrefs => ({ ...p, ...styleSettings(s) });

/** The style the reader's settings are now, if they are one. */
export function currentStyle(p: LookPrefs): ReadingStyle | null {
  const same = (a: number, b: number) => Math.abs(a - b) < 0.001;
  return (
    STYLES.find((s) => {
      const w = withStyle(p, s);
      return themeChoice(w) === themeChoice(p) && normalHex(w.readText) === normalHex(p.readText) && normalHex(w.readBg) === normalHex(p.readBg) &&
        w.readFont === p.readFont && w.readMargin === p.readMargin && w.readPaper === p.readPaper && same(w.fontScale, p.fontScale) && same(w.lineSpacing, p.lineSpacing);
    }) ?? null
  );
}

/** The reading settings as they first were. */
export const LOOK_DEFAULTS = { readText: '', readBg: '', readFont: 'book', readMargin: 'normal', readPaper: 'auto', fontScale: 1, lineSpacing: 1 } as const;

/** Ready text colours and page colours to pick from. */
export const TEXT_SWATCHES = ['#1c1712', '#000000', '#3b2a17', '#5a1a1a', '#1d3557', '#21402a', '#4a4a4a', '#efe4cf', '#ffffff', '#d8dee9', '#ffd400', '#f2c48d'];
export const BG_SWATCHES = ['#ffffff', '#fbf7ef', '#f4ecdc', '#f2e5cb', '#edf3e8', '#e9f1f8', '#f9edf0', '#e8e8e8', '#1e2329', '#0f1726', '#18130e', '#000000'];
