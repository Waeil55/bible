// Colours of the three themes (the website's: classic parchment, light, dark).
export type ThemeName = 'classic' | 'light' | 'dark';

export interface Palette {
  name: ThemeName;
  dark: boolean;
  bg: string;        // page
  card: string;      // grouped rows, cards
  text: string;
  muted: string;
  tint: string;      // accent (buttons, active tab)
  gold: string;
  border: string;
  verseNum: string;
  chip: string;
  highlight: Record<string, string>;
}

const HL_LIGHT = { yellow: 'rgba(250, 204, 21, 0.38)', green: 'rgba(74, 222, 128, 0.32)', blue: 'rgba(96, 165, 250, 0.32)', pink: 'rgba(244, 114, 182, 0.32)' };
const HL_DARK = { yellow: 'rgba(250, 204, 21, 0.28)', green: 'rgba(74, 222, 128, 0.24)', blue: 'rgba(96, 165, 250, 0.26)', pink: 'rgba(244, 114, 182, 0.26)' };

export const THEMES: Record<ThemeName, Palette> = {
  classic: {
    name: 'classic', dark: false, bg: '#f4ecdc', card: '#fbf6ec', text: '#2b1d0e', muted: '#8a7a66', tint: '#7a2e12', gold: '#b8892b',
    border: 'rgba(43, 29, 14, 0.12)', verseNum: '#b5651d', chip: 'rgba(122, 46, 18, 0.08)', highlight: HL_LIGHT,
  },
  light: {
    name: 'light', dark: false, bg: '#ffffff', card: '#f4f4f6', text: '#16130f', muted: '#7c7468', tint: '#8a3a16', gold: '#b8892b',
    border: 'rgba(0, 0, 0, 0.1)', verseNum: '#b5651d', chip: 'rgba(138, 58, 22, 0.08)', highlight: HL_LIGHT,
  },
  dark: {
    name: 'dark', dark: true, bg: '#18130e', card: '#231c15', text: '#efe4cf', muted: '#a8977c', tint: '#e0a458', gold: '#d6b45a',
    border: 'rgba(255, 240, 210, 0.12)', verseNum: '#e0a458', chip: 'rgba(224, 164, 88, 0.12)', highlight: HL_DARK,
  },
};

export const HIGHLIGHT_COLORS = ['yellow', 'green', 'blue', 'pink'] as const;
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number];

export const FONTS = {
  arabic: { fontFamily: undefined as string | undefined },
};
