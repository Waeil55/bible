// The themes, the reader's own colours and the reading styles: everything on a reading page stays readable.
import { contrast, ensureContrast, fillFor, hsl, isDark, isHex, luminance, mix, normalHex, over, parseColor } from '@/lib/colors';
import {
  chooseTheme, currentStyle, customPalette, fontFamily, LOOK_DEFAULTS, resolveLook, STYLES, styleSettings, themeChoice, themePalette, versionFont, withStyle,
  BG_SWATCHES, TEXT_SWATCHES, type LookPrefs,
} from '@/lib/look';
import { baseOf, DARK_THEMES, HIGHLIGHT_COLORS, knownTheme, LIGHT_THEMES, onParchment, onTint, PARCHMENT, THEME_NAMES, THEMES, type Palette } from '@/lib/theme';

const prefs = (p: Partial<LookPrefs> = {}): LookPrefs => ({ theme: 'classic', palette: '', ...LOOK_DEFAULTS, ...p });

/** What has to read on a reading page, whatever its colours. */
function expectReadable(c: Palette, where: string = c.name) {
  const ok = (what: string, ratio: number, min: number) => expect([where, what, ratio >= min]).toEqual([where, what, true]);
  ok('text', contrast(c.text, c.bg), 4.5);
  ok('muted', contrast(c.muted, c.bg), 4.5);
  ok('tint (links, headings)', contrast(c.tint, c.bg), 4.5);
  ok('verse numbers', contrast(c.verseNum, c.bg), 4.5);
  ok('ornaments', contrast(c.gold, c.bg), 3);
  ok('text on cards', contrast(c.text, c.card), 4.5);
  ok('tint on cards', contrast(c.tint, c.card), 4.5);
  ok('tint on its chip', contrast(c.tint, over(c.chip, c.bg)), 4.5);
  for (const h of HIGHLIGHT_COLORS) ok(`text on ${h} highlight`, contrast(c.text, over(c.highlight[h], c.bg)), 4.5);
  ok('the word being read aloud', contrast(c.text, over(c.now, over(c.chip, c.bg))), 4.5);
  // and the word being read aloud shows: it is not the verse's own fill
  const verse = over(c.chip, c.bg);
  const mark = over(c.now, verse);
  ok('the word being read stands out', contrast(mark, verse), 1.12);
  // as a marker: deeper on a light page, brighter on a dark one (when the text leaves room for it)
  if (contrast(c.text, c.bg) >= 7) expect([where, 'the mark goes the right way', c.dark ? luminance(mark) > luminance(verse) : luminance(mark) < luminance(verse)]).toEqual([where, 'the mark goes the right way', true]);
}

describe('colours', () => {
  it('reads every way the app writes a colour', () => {
    expect(parseColor('#fff')).toEqual({ rgb: [255, 255, 255], a: 1 });
    expect(parseColor('#7a2e12')).toEqual({ rgb: [122, 46, 18], a: 1 });
    expect(parseColor('rgba(250, 204, 21, 0.38)')).toEqual({ rgb: [250, 204, 21], a: 0.38 });
    expect(parseColor('rgb(1,2,3)')).toEqual({ rgb: [1, 2, 3], a: 1 });
    expect(parseColor('red')).toBeNull();
    expect(isHex('#abc')).toBe(true);
    expect(isHex('abc')).toBe(false);
    expect(normalHex(' #ABC ')).toBe('#aabbcc');
    expect(normalHex('nope')).toBe('');
  });

  it('measures contrast as WCAG does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });

  it('mixes and lays translucent colours on a page', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(over('rgba(0, 0, 0, 0.5)', '#ffffff')).toBe('#808080');
    expect(over('#123456', '#ffffff')).toBe('#123456');
  });

  it('tells light pages from dark ones', () => {
    expect(isDark('#000000')).toBe(true);
    expect(isDark('#18130e')).toBe(true);
    expect(isDark('#f4ecdc')).toBe(false);
    expect(isDark('#ffd400')).toBe(false);
  });

  it('moves a colour until it reads, keeping it when it already does', () => {
    expect(ensureContrast('#000000', '#ffffff')).toBe('#000000');
    for (const bg of ['#ffffff', '#777777', '#808080', '#0f1726', '#ffd400', '#3366ff', '#f1d29c']) {
      for (const fg of ['#ffffff', '#e0a458', '#7a2e12', bg]) expect(contrast(ensureContrast(fg, bg), bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('makes a fill as strong as the text allows', () => {
    const f = fillFor('#ffffff', '#000000', '#facc15', 0.4);
    expect(f).toBe('rgba(250, 204, 21, 0.4)');
    // grey text that barely reads on white: the fill gets fainter so it still reads
    const g = fillFor('#ffffff', '#6b6b6b', '#4ade80', 0.4);
    expect(contrast('#6b6b6b', over(g, '#ffffff'))).toBeGreaterThanOrEqual(4.5);
  });

  it('makes colours from hue, saturation and lightness', () => {
    expect(hsl(0, 1, 0.5)).toBe('#ff0000');
    expect(hsl(120, 1, 0.5)).toBe('#00ff00');
    expect(hsl(240, 1, 0.5)).toBe('#0000ff');
    expect(hsl(0, 0, 1)).toBe('#ffffff');
  });
});

describe('the themes', () => {
  it('has many themes, light and dark, each named as it is listed', () => {
    expect(LIGHT_THEMES.length).toBeGreaterThanOrEqual(7);
    expect(DARK_THEMES.length).toBeGreaterThanOrEqual(6);
    for (const n of THEME_NAMES) expect(THEMES[n].name).toBe(n);
    for (const n of LIGHT_THEMES) expect([n, THEMES[n].dark, isDark(THEMES[n].bg)]).toEqual([n, false, false]);
    for (const n of DARK_THEMES) expect([n, THEMES[n].dark, isDark(THEMES[n].bg)]).toEqual([n, true, true]);
  });

  it('keeps everything readable in every theme', () => {
    for (const n of THEME_NAMES) {
      const c = THEMES[n];
      expectReadable(c);
      // the words on a filled button
      expect([n, contrast(onTint(c), c.tint) >= 4.5]).toEqual([n, true]);
      // a theme's text reads easily, not only just
      expect([n, contrast(c.text, c.bg) >= 7]).toEqual([n, true]);
    }
  });

  it('keeps the parchment readable', () => {
    expectReadable(onParchment(THEMES.classic), 'parchment');
    expect(contrast(THEMES.classic.tint, PARCHMENT.edge)).toBeGreaterThanOrEqual(3);
  });

  it('high contrast is high', () => {
    expect(contrast(THEMES.contrast.text, THEMES.contrast.bg)).toBeGreaterThanOrEqual(20);
    expect(contrast(THEMES.contrastDark.text, THEMES.contrastDark.bg)).toBeGreaterThanOrEqual(20);
    expect(contrast(THEMES.contrastDark.tint, THEMES.contrastDark.bg)).toBeGreaterThanOrEqual(12);
  });
});

describe('choosing a theme', () => {
  it('keeps a theme older copies of the app know in prefs.theme', () => {
    expect(chooseTheme('classic')).toEqual({ theme: 'classic', palette: '' });
    expect(chooseTheme('dark')).toEqual({ theme: 'dark', palette: '' });
    expect(chooseTheme('system')).toEqual({ theme: 'system', palette: '' });
    expect(chooseTheme('ocean')).toEqual({ theme: 'light', palette: 'ocean' });
    expect(chooseTheme('oled')).toEqual({ theme: 'dark', palette: 'oled' });
    for (const n of THEME_NAMES) expect(['classic', 'light', 'dark']).toContain(baseOf(n));
  });

  it('reads the choice back, and anything unknown as the classic theme', () => {
    for (const n of [...THEME_NAMES, 'system' as const]) expect(themeChoice(chooseTheme(n))).toBe(n);
    expect(themeChoice({ theme: 'light', palette: 'from-a-newer-app' })).toBe('light');
    expect(themeChoice({ theme: 'purple', palette: '' })).toBe('classic');
    expect(knownTheme('night')).toBe('night');
    expect(knownTheme(3)).toBeNull();
  });

  it('follows the phone in the system theme', () => {
    expect(themePalette({ theme: 'system', palette: '' }, true)).toBe(THEMES.dark);
    expect(themePalette({ theme: 'system', palette: '' }, false)).toBe(THEMES.light);
    expect(themePalette({ theme: 'dark', palette: 'rose' }, true)).toBe(THEMES.rose);
  });
});

describe("the reader's own colours", () => {
  const pairs: [string, string][] = [];
  for (const text of TEXT_SWATCHES) for (const bg of BG_SWATCHES) if (contrast(text, bg) >= 4.5) pairs.push([text, bg]);

  it('keeps verse numbers, links, highlights and the word being read readable on every ready pair', () => {
    expect(pairs.length).toBeGreaterThan(50);
    for (const base of [THEMES.classic, THEMES.dark, THEMES.ocean, THEMES.contrastDark]) {
      for (const [text, bg] of pairs) expectReadable(customPalette(base, text, bg), `${base.name} ${text} on ${bg}`);
    }
  });

  it('keeps them readable on odd colours too', () => {
    for (const [text, bg] of [['#000000', '#ffd400'], ['#ffffff', '#3366ff'], ['#000000', '#808080'], ['#ffffff', '#7a2e12'], ['#000000', '#7fc4d6'], ['#ffffff', '#2d6a3e'], ['#1c1712', '#f39478']]) {
      expectReadable(customPalette(THEMES.classic, text, bg), `${text} on ${bg}`);
    }
  });

  it('takes the page colour alone and picks a text colour that reads on it', () => {
    const look = resolveLook(THEMES.classic, prefs({ readBg: '#000000' }));
    expect(look.custom).toBe(true);
    expect(look.c.bg).toBe('#000000');
    expect(look.c.dark).toBe(true);
    expect(contrast(look.c.text, '#000000')).toBeGreaterThanOrEqual(7);
    // the parchment gives way to a page colour of one's own
    expect(look.paper).toBe('plain');
  });

  it('keeps the parchment for a text colour alone', () => {
    const look = resolveLook(THEMES.classic, prefs({ readText: '#1d3557' }));
    expect(look.paper).toBe('parchment');
    expect(look.c.text).toBe('#1d3557');
    expect(look.c.bg).toBe(PARCHMENT.middle);
    expectReadable(look.c, 'navy on parchment');
  });

  it('ignores what is no colour', () => {
    const look = resolveLook(THEMES.ocean, prefs({ readText: 'blue', readBg: '#12' }));
    expect(look.custom).toBe(false);
    expect(look.c).toBe(THEMES.ocean);
  });
});

describe('the reading look', () => {
  it('is the parchment in the classic theme, plain in the others, as before', () => {
    expect(resolveLook(THEMES.classic, prefs()).paper).toBe('parchment');
    expect(resolveLook(THEMES.classic, prefs()).edge).toBe(PARCHMENT.edge);
    expect(resolveLook(THEMES.dark, prefs()).paper).toBe('plain');
    expect(resolveLook(THEMES.dark, prefs()).c).toBe(THEMES.dark);
    expect(resolveLook(THEMES.night, prefs({ readPaper: 'paper' })).paper).toBe('paper');
  });

  it('falls back to the defaults for settings it does not know', () => {
    const look = resolveLook(THEMES.light, prefs({ readFont: 'comic', readMargin: 'huge', readPaper: 'stone', fontScale: 0, lineSpacing: -1 }));
    expect([look.font, look.margin, look.paper, look.scale, look.spacing]).toEqual(['book', 'normal', 'plain', 1, 1]);
  });

  it('keeps the Bible in its book fonts and the other pages in the phone letters by default', () => {
    expect(fontFamily('book', true, 'bible')).toBe('NotoNaskhArabic_500Medium');
    expect(fontFamily('book', false, 'bible')).toBe('CrimsonPro_400Regular');
    expect(fontFamily('book', true, 'prose')).toBeUndefined();
    expect(fontFamily('print', false, 'prose')).toBe('CrimsonPro_400Regular');
    expect(fontFamily('manuscript', true, 'bible')).toBe('Amiri_400Regular');
    expect(fontFamily('modern', true, 'bible')).toBeUndefined();
    expect(fontFamily('bold', true, 'bible')).toBe('NotoNaskhArabic_700Bold');
  });

  it('gives a version in another script its own font', () => {
    expect(versionFont('book', 'zh', undefined)).toBeUndefined();
    expect(versionFont('manuscript', 'zh', undefined)).toBeUndefined();
    expect(versionFont('manuscript', 'ar', 'NotoNaskhArabic_500Medium')).toBe('Amiri_400Regular');
    expect(versionFont('modern', 'fr', 'CrimsonPro_400Regular')).toBeUndefined();
    expect(versionFont('book', 'fr', 'CrimsonPro_400Regular')).toBe('CrimsonPro_400Regular');
  });
});

describe('the reading styles', () => {
  it('are many, each different, and each readable', () => {
    expect(STYLES.length).toBeGreaterThanOrEqual(7);
    expect(new Set(STYLES.map((s) => s.id)).size).toBe(STYLES.length);
    for (const s of STYLES) {
      const p = withStyle(prefs(), s);
      const look = resolveLook(themePalette(p, false), p);
      expectReadable(look.c, `style ${s.id}`);
    }
  });

  it('are recognised once set, and no longer once changed', () => {
    for (const s of STYLES) {
      const p = { ...prefs({ theme: 'dark' }), ...styleSettings(s) } as LookPrefs;
      expect(currentStyle(p)?.id).toBe(s.id);
      expect(currentStyle({ ...p, fontScale: p.fontScale + 0.3 })).toBeNull();
    }
  });

  it('a style without its own colours clears the reader’s colours', () => {
    const p = withStyle(prefs({ readText: '#ffffff', readBg: '#000000' }), STYLES.find((s) => s.id === 'night')!);
    expect([p.readText, p.readBg]).toEqual(['', '']);
    expect(themeChoice(p)).toBe('night');
  });
});
