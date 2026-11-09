// The pieces of the reading-look settings (app/reading.tsx, the reader's Aa sheet, Settings): a theme's tile, the row
// of themes, a reading style's card, the live preview on a real verse, and the colour picker.
import { Text } from '@/components/ScaledText';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { loadChapter } from '../engine';
import { contrast, hsl, normalHex } from '../lib/colors';
import { useAsync, useLang, useT, useTheme } from '../lib/hooks';
import type { StringKey } from '../lib/i18n';
import { chooseTheme, MARGINS, resolveLook, themeChoice, withStyle, type FontId, type Look, type LookPrefs, type MarginId, type PaperPref, type ReadingStyle, type ThemeChoice } from '../lib/look';
import { setPrefs, useApp } from '../lib/store';
import { bibleFont, DARK_THEMES, LIGHT_THEMES, onTint, THEMES } from '../lib/theme';
import { Icon } from './Icon';
import { lookFont, Paper } from './Reading';
import { ChipRow, Field } from './ui';

export const THEME_LABEL: Record<ThemeChoice, StringKey> = {
  classic: 'thClassic', light: 'thLight', dark: 'thDark', system: 'thSystem', sepia: 'thSepia', coptic: 'thCoptic', sage: 'thSage', ocean: 'thOcean', rose: 'thRose',
  contrast: 'thContrast', night: 'thNight', oled: 'thOled', slate: 'thSlate', forest: 'thForest', icon: 'thIcon', contrastDark: 'thContrastDark',
};
export const STYLE_LABEL: Record<string, [StringKey, StringKey]> = {
  classic: ['stClassic', 'stClassicSub'], modern: ['stModern', 'stModernSub'], night: ['stNight', 'stNightSub'], large: ['stLarge', 'stLargeSub'],
  manuscript: ['stManuscript', 'stManuscriptSub'], minimal: ['stMinimal', 'stMinimalSub'], book: ['stBook', 'stBookSub'], oled: ['stOled', 'stOledSub'],
  icon: ['stIcon', 'stIconSub'], sea: ['stSea', 'stSeaSub'], contrast: ['stContrast', 'stContrastSub'],
};
export const FONT_LABEL: Record<FontId, StringKey> = { book: 'fnBook', print: 'fnPrint', manuscript: 'fnManuscript', modern: 'fnModern', bold: 'fnBold' };
export const MARGIN_LABEL: Record<MarginId, StringKey> = { narrow: 'mgNarrow', normal: 'mgNormal', wide: 'mgWide' };
export const PAPER_LABEL: Record<PaperPref, StringKey> = { auto: 'ppAuto', parchment: 'ppParchment', paper: 'ppPaper', plain: 'ppPlain' };

/** The reading settings, as lib/look.ts takes them. */
export function useLookPrefs(): LookPrefs {
  const p = useApp((s) => s.prefs);
  return { theme: p.theme, palette: p.palette, readText: p.readText, readBg: p.readBg, readFont: p.readFont, readMargin: p.readMargin, readPaper: p.readPaper, fontScale: p.fontScale, lineSpacing: p.lineSpacing };
}

/** A style's look over the reader's settings (its theme, or the reader's when it brings none). */
export function styleLook(style: ReadingStyle, p: LookPrefs, phoneDark: boolean): Look {
  const w = withStyle(p, style);
  const choice = themeChoice(w);
  const base = choice === 'system' ? (phoneDark ? THEMES.dark : THEMES.light) : THEMES[choice];
  return resolveLook(base, w);
}

/** One theme as a small page: its page colour, its letters and its accents. */
export function ThemeTile({ name, selected, onPress, small }: { name: ThemeChoice; selected: boolean; onPress: () => void; small?: boolean }) {
  const app = useTheme();
  const t = useT();
  const ar = useLang() === 'ar';
  const size = small ? 54 : 64;
  const page = (p: (typeof THEMES)[keyof typeof THEMES]) => (
    <View style={[styles.tileHalf, { backgroundColor: p.bg }]}>
      <Text style={{ color: p.text, fontSize: small ? 15 : 17, fontFamily: bibleFont(ar) }}>{ar ? 'أب' : 'Aa'}</Text>
      <View style={styles.dots}>
        <View style={[styles.dot, { backgroundColor: p.tint }]} />
        <View style={[styles.dot, { backgroundColor: p.verseNum }]} />
      </View>
    </View>
  );
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={t(THEME_LABEL[name])} style={({ pressed }) => [styles.tileWrap, { width: size + 10, opacity: pressed ? 0.7 : 1 }]}>
      <View style={[styles.tile, { width: size, height: size, borderColor: selected ? app.tint : app.border, borderWidth: selected ? 2.5 : 1 }]}>
        {name === 'system' ? (
          <View style={styles.split}>
            {page(THEMES.light)}
            {page(THEMES.dark)}
          </View>
        ) : page(THEMES[name])}
        {selected && !small ? (
          <View style={[styles.check, { backgroundColor: app.tint }]}>
            <Icon name="check" size={11} color={onTint(app)} />
          </View>
        ) : null}
      </View>
      <Text numberOfLines={2} style={[styles.tileLabel, { color: selected ? app.tint : app.muted, fontWeight: selected ? '700' : '500' }]}>{t(THEME_LABEL[name])}</Text>
    </Pressable>
  );
}

/** Every theme in one sideways row (the Aa sheet, Settings). */
export function ThemeStrip() {
  const theme = useApp((s) => s.prefs.theme);
  const palette = useApp((s) => s.prefs.palette);
  const now = themeChoice({ theme, palette });
  const all: ThemeChoice[] = [...LIGHT_THEMES, ...DARK_THEMES, 'system'];
  return (
    <ChipRow style={styles.strip}>
      {all.map((n) => <ThemeTile key={n} name={n} small selected={now === n} onPress={() => setPrefs(chooseTheme(n))} />)}
    </ChipRow>
  );
}

/** The verses the preview shows: a real verse (Psalm 23 in the Bible the app has), and these until it is loaded. */
const SAMPLE = {
  ar: ['الرب راعي فلا يعوزني شيء.', 'في مراع خضر يربضني. إلى مياه الراحة يوردني.'],
  en: ['The LORD is my shepherd; I shall not want.', 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.'],
};

export function usePreviewVerses(arabic: boolean): string[] {
  const { data } = useAsync(() => loadChapter('Ps', 23), []);
  const vs = data?.verses;
  const real = vs && vs.length > 1 ? [vs[0], vs[1]].map((v) => (arabic ? v.ar : v.en)).filter(Boolean) : [];
  return real.length === 2 ? real : SAMPLE[arabic ? 'ar' : 'en'];
}

/** The words of a verse with one of them marked as the word being read aloud. */
function marked(text: string, at: number, style: object) {
  let n = -1;
  return text.split(/(\s+)/).map((part, i) => {
    if (!part || /^\s+$/.test(part)) return part;
    n++;
    return n === at ? <Text key={i} style={style}>{part}</Text> : part;
  });
}

/**
 * A reading page in small: the look's paper and colours, its font, size, spacing and margins, with what has to stay
 * readable on it: a verse number, the verse being read with its word marked, a highlight, and a link.
 */
export function ReadingPreview({ look, verses, arabic, compact }: { look: Look & { fontsReady?: boolean }; verses: string[]; arabic: boolean; compact?: boolean }) {
  const t = useT();
  const c = look.c;
  const k = compact ? 0.62 : 1;
  const fs = (arabic ? 21 : 19) * look.scale * k;
  const lh = fs * (arabic ? 1.85 : 1.62) * look.spacing;
  const font = lookFont(look, arabic, 'bible');
  const text = { color: c.text, fontSize: fs, lineHeight: lh, fontFamily: font, textAlign: arabic ? 'right' : 'left', writingDirection: arabic ? 'rtl' : 'ltr' } as const;
  const num = { color: c.verseNum, fontSize: fs * 0.6, fontWeight: '600' } as const;
  const pad = (compact ? 0.45 : 1) * MARGINS[look.margin].reader + 8;
  return (
    <View style={[styles.preview, { backgroundColor: c.bg, borderColor: c.border, paddingHorizontal: pad }, compact && styles.previewSmall]}>
      <Paper look={look} />
      {compact ? null : (
        <Text style={[styles.pvTitle, { color: c.tint, fontFamily: arabic ? 'Amiri_700Bold' : 'CrimsonPro_600SemiBold' }]}>{arabic ? 'المزمور ٢٣' : 'Psalm 23'}</Text>
      )}
      {compact ? null : <Text style={[styles.pvOrnament, { color: c.gold }]}>✦ ✦ ✦</Text>}
      <View style={[styles.pvVerse, { backgroundColor: c.chip, borderColor: c.tint }, compact && styles.pvVerseSmall]}>
        <Text numberOfLines={compact ? 3 : undefined} style={text}>
          <Text style={num}>1 </Text>
          {marked(verses[0], 2, { backgroundColor: c.now, borderRadius: 4 })}
        </Text>
      </View>
      {compact ? null : (
        <View style={[styles.pvVerse, { backgroundColor: c.highlight.yellow, borderColor: 'transparent' }]}>
          <Text style={text}>
            <Text style={num}>2 </Text>
            {verses[1]}
            <Text style={{ color: c.tint, fontSize: fs * 0.7 }}>  ★</Text>
          </Text>
        </View>
      )}
      {compact ? null : (
        <Text style={[styles.pvLink, { color: c.tint, textAlign: arabic ? 'right' : 'left' }]}>{t('lookLink')} ›</Text>
      )}
    </View>
  );
}

/** A reading style's card: its look on a verse, its name, and whether it is the one in use. */
export function StyleCard({ style, look, verses, arabic, selected, inUse, onPress, width }: { style: ReadingStyle; look: Look & { fontsReady?: boolean }; verses: string[]; arabic: boolean; selected: boolean; inUse: boolean; onPress: () => void; width: number }) {
  const app = useTheme();
  const t = useT();
  const [name, sub] = STYLE_LABEL[style.id] ?? ['lookStyles', 'lookStyles'];
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={t(name)} style={({ pressed }) => [styles.card, { width, backgroundColor: app.card, borderColor: selected ? app.tint : app.border, borderWidth: selected ? 2.5 : 1, opacity: pressed ? 0.8 : 1 }]}>
      <ReadingPreview look={look} verses={verses} arabic={arabic} compact />
      <View style={styles.cardText}>
        <Text numberOfLines={1} style={[styles.cardName, { color: app.text, textAlign: arabic ? 'right' : 'left' }]}>{t(name)}</Text>
        <Text numberOfLines={2} style={[styles.cardSub, { color: app.muted, textAlign: arabic ? 'right' : 'left' }]}>{t(sub)}</Text>
        {inUse ? (
          <View style={[styles.badge, { backgroundColor: app.chip, alignSelf: arabic ? 'flex-end' : 'flex-start' }]}>
            <Text style={{ color: app.tint, fontSize: 11, fontWeight: '700' }}>✓ {t('lookInUse')}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const HUES = [0, 20, 35, 50, 90, 140, 175, 200, 220, 255, 285, 320];
const SHADES = [0.1, 0.2, 0.32, 0.45, 0.6, 0.75, 0.88, 0.95];

/**
 * A colour to choose: the theme's own, a ready colour, or any other (a hue, then its shade, or its code typed in).
 * No native picker, so it is the same on the phones and on the web.
 */
export function ColorPicker({ label, value, themeColor, swatches, onChange }: { label: string; value: string; themeColor: string; swatches: string[]; onChange: (hex: string) => void }) {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const current = normalHex(value);
  const [open, setOpen] = useState(false);
  const [hue, setHue] = useState<number | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const row = rtl ? 'row-reverse' : 'row';
  const ring = (on: boolean) => ({ borderColor: on ? c.tint : c.border, borderWidth: on ? 3 : 1 });
  const shades = hue == null ? SHADES.map((l) => hsl(0, 0, l)) : SHADES.map((l) => hsl(hue, l > 0.85 ? 0.45 : 0.6, l));
  return (
    <View style={styles.picker}>
      <View style={[styles.pickHead, { flexDirection: row }]}>
        <Text style={[styles.pickLabel, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{label}</Text>
        <View style={[styles.current, { backgroundColor: current || themeColor, borderColor: c.border }]} />
      </View>
      <View style={[styles.swatches, { flexDirection: row }]}>
        <Pressable onPress={() => onChange('')} accessibilityRole="radio" accessibilityState={{ selected: !current }} accessibilityLabel={t('lookThemeColor')} style={[styles.swatch, styles.themeSwatch, { backgroundColor: themeColor }, ring(!current)]}>
          <Text style={{ color: contrast(themeColor, '#000000') > contrast(themeColor, '#ffffff') ? '#000' : '#fff', fontSize: 10, fontWeight: '800' }}>{rtl ? 'سمة' : 'auto'}</Text>
        </Pressable>
        {swatches.map((s) => (
          <Pressable key={s} onPress={() => onChange(s)} accessibilityRole="radio" accessibilityState={{ selected: current === s }} accessibilityLabel={s} style={[styles.swatch, { backgroundColor: s }, ring(current === s)]} />
        ))}
        <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={t('lookCustom')} style={[styles.swatch, styles.more, { borderColor: open ? c.tint : c.border }]}>
          {HUES.slice(0, 6).map((h, i) => (
            <View key={h} style={[styles.wedge, { backgroundColor: hsl(h, 0.75, 0.55), transform: [{ rotate: `${i * 60}deg` }] }]} />
          ))}
          <View style={[styles.moreDot, { backgroundColor: c.card }]}>
            <Text style={{ color: c.tint, fontSize: 14, fontWeight: '800' }}>{open ? '−' : '+'}</Text>
          </View>
        </Pressable>
      </View>
      {open ? (
        <View style={[styles.custom, { borderColor: c.border }]}>
          <Text style={[styles.small, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('lookHue')}</Text>
          <View style={[styles.swatches, { flexDirection: row }]}>
            <Pressable onPress={() => setHue(null)} accessibilityRole="radio" accessibilityState={{ selected: hue == null }} accessibilityLabel="grey" style={[styles.hue, { backgroundColor: '#8a8a8a' }, ring(hue == null)]} />
            {HUES.map((h) => (
              <Pressable key={h} onPress={() => setHue(h)} accessibilityRole="radio" accessibilityState={{ selected: hue === h }} accessibilityLabel={`${h}°`} style={[styles.hue, { backgroundColor: hsl(h, 0.7, 0.5) }, ring(hue === h)]} />
            ))}
          </View>
          <Text style={[styles.small, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('lookShade')}</Text>
          <View style={[styles.shades, { flexDirection: row }]}>
            {shades.map((s) => (
              <Pressable key={s} onPress={() => onChange(s)} accessibilityRole="radio" accessibilityState={{ selected: current === s }} accessibilityLabel={s} style={[styles.shade, { backgroundColor: s }, ring(current === s)]} />
            ))}
          </View>
          <View style={[styles.hexRow, { flexDirection: row }]}>
            <Text style={{ color: c.muted, fontSize: 13 }}>{t('lookHex')}</Text>
            <Field
              value={typed ?? current}
              onChangeText={(v) => {
                setTyped(v);
                const hex = normalHex(v.startsWith('#') ? v : `#${v}`);
                if (hex) onChange(hex);
              }}
              onBlur={() => setTyped(null)}
              placeholder="#1c1712"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={7}
              style={styles.hexField}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { gap: 2, paddingVertical: 4, paddingHorizontal: 2 },
  tileWrap: { alignItems: 'center', gap: 5 },
  tile: { borderRadius: 14, overflow: 'hidden' },
  split: { flex: 1, flexDirection: 'row' },
  tileHalf: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  check: { position: 'absolute', top: 4, right: 4, width: 17, height: 17, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { fontSize: 11.5, textAlign: 'center' },
  preview: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', paddingTop: 10, paddingBottom: 16, gap: 4 },
  previewSmall: { height: 104, paddingTop: 10, paddingBottom: 6, borderRadius: 0, borderWidth: 0, justifyContent: 'center' },
  pvTitle: { fontSize: 24, textAlign: 'center' },
  pvOrnament: { letterSpacing: 6, textAlign: 'center', marginBottom: 4 },
  pvVerse: { paddingVertical: 5, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1.5 },
  pvVerseSmall: { paddingVertical: 3, paddingHorizontal: 6 },
  pvLink: { marginTop: 6, paddingHorizontal: 8, fontSize: 15, fontWeight: '700', textDecorationLine: 'underline' },
  card: { borderRadius: 16, overflow: 'hidden' },
  cardText: { padding: 10, gap: 2 },
  cardName: { fontSize: 14.5, fontWeight: '800' },
  cardSub: { fontSize: 12, lineHeight: 16 },
  badge: { marginTop: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  picker: { paddingVertical: 10, gap: 10 },
  pickHead: { alignItems: 'center', gap: 10 },
  pickLabel: { flex: 1, fontSize: 16, fontWeight: '600' },
  current: { width: 30, height: 30, borderRadius: 8, borderWidth: 1 },
  swatches: { flexWrap: 'wrap', gap: 9 },
  swatch: { width: 34, height: 34, borderRadius: 17 },
  themeSwatch: { alignItems: 'center', justifyContent: 'center' },
  more: { borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  wedge: { position: 'absolute', width: 34, height: 17, top: 0, transformOrigin: 'bottom' },
  moreDot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  custom: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 8 },
  small: { fontSize: 12.5, fontWeight: '600' },
  hue: { width: 28, height: 28, borderRadius: 14 },
  shades: { gap: 6 },
  shade: { flex: 1, height: 34, borderRadius: 8 },
  hexRow: { alignItems: 'center', gap: 10 },
  hexField: { flex: 1 },
});
