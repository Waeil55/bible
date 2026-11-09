// The reading look: a live preview on a real verse, the gallery of reading styles (tap to preview, then use), every
// theme, the reader's own text and page colours, the font, size, spacing, margins and paper. What is chosen here is the
// look of the Bible reader, the explanations, the Agpeya and the library's books (lib/look.ts).
import { Text } from '@/components/ScaledText';
import { useState } from 'react';
import { Pressable, StyleSheet, useColorScheme, useWindowDimensions, View } from 'react-native';

import { ColorPicker, FONT_LABEL, MARGIN_LABEL, PAPER_LABEL, ReadingPreview, STYLE_LABEL, styleLook, StyleCard, ThemeTile, useLookPrefs, usePreviewVerses } from '@/components/LookParts';
import { useBoldArabic, useLook } from '@/components/Reading';
import { Stepper } from '@/components/ReaderSettings';
import { Button, Group, Page, SectionTitle, Segmented } from '@/components/ui';
import { contrast, ensureContrast } from '@/lib/colors';
import { useAppTheme, useLang, useT, useTheme } from '@/lib/hooks';
import { BG_SWATCHES, BOLD_ARABIC, chooseTheme, currentStyle, FONT_IDS, fontFamily, LOOK_DEFAULTS, MARGIN_IDS, PAPERS, resolveLook, STYLES, styleSettings, TEXT_SWATCHES, themeChoice, type FontId, type MarginId, type PaperPref, type ReadingStyle, type ThemeChoice } from '@/lib/look';
import { setPrefs, useApp } from '@/lib/store';
import { DARK_THEMES, LIGHT_THEMES } from '@/lib/theme';

const round = (n: number) => Math.round(n * 100) / 100;

export default function ReadingLookScreen() {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const arabic = useApp((s) => s.prefs.readLang) === 'ar';
  const phoneDark = useColorScheme() === 'dark';
  const { width } = useWindowDimensions();
  const p = useLookPrefs();
  const look = useLook();
  // the bold letters are in the gallery: loaded now, so its cards show them
  const boldReady = useBoldArabic(true);
  const verses = usePreviewVerses(arabic);
  const [trying, setTrying] = useState<ReadingStyle | null>(null);
  const inUse = currentStyle(p);
  const shown = trying ? { ...styleLook(trying, p, phoneDark), fontsReady: boldReady } : look;
  const choice = themeChoice(p);
  const row = rtl ? 'row-reverse' : 'row';
  // two cards a row, within the page's width
  const cardWidth = Math.floor((Math.min(width, 760) - 32 - 12) / 2);
  const ratio = contrast(look.c.text, look.c.bg);
  // what each colour is without one's own: the swatch that goes back to it shows it
  const app = useAppTheme();
  const themeText = resolveLook(app, { ...p, readText: '' }).c.text;
  const themeBg = resolveLook(app, { ...p, readBg: '' }).c.bg;

  const tryStyle = (s: ReadingStyle) => setTrying(inUse?.id === s.id ? null : s);
  const applyStyle = () => {
    if (!trying) return;
    setPrefs(styleSettings(trying));
    setTrying(null);
  };
  const chooseColor = (key: 'readText' | 'readBg') => (hex: string) => {
    setTrying(null);
    setPrefs({ [key]: hex });
  };

  return (
    <Page stickyHeaderIndices={[0]}>
      <View style={[styles.sticky, { backgroundColor: c.bg }]}>
        <ReadingPreview look={shown} verses={verses} arabic={arabic} />
        {trying ? (
          <View style={styles.trying}>
            <Text numberOfLines={1} style={[styles.tryingText, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{t('lookTrying', { s: t(STYLE_LABEL[trying.id]?.[0] ?? 'lookStyles') })}</Text>
            <View style={[styles.tryingButtons, { flexDirection: row }]}>
              <View style={styles.flex}>
                <Button title={t('lookUseStyle')} icon="check" onPress={applyStyle} />
              </View>
              <View style={styles.flex}>
                <Button title={t('lookBack')} kind="ghost" onPress={() => setTrying(null)} />
              </View>
            </View>
          </View>
        ) : null}
      </View>
      <Text style={[styles.note, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('lookPreviewNote')}</Text>

      <SectionTitle>{t('lookStyles')}</SectionTitle>
      <Text style={[styles.note, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('lookStylesHint')}</Text>
      <View style={[styles.grid, { flexDirection: row }]}>
        {STYLES.map((s) => (
          <StyleCard key={s.id} style={s} look={{ ...styleLook(s, p, phoneDark), fontsReady: boldReady }} verses={verses} arabic={arabic} selected={trying?.id === s.id} inUse={inUse?.id === s.id} onPress={() => tryStyle(s)} width={cardWidth} />
        ))}
      </View>

      <SectionTitle>{t('lookLightThemes')}</SectionTitle>
      <ThemeGrid names={[...LIGHT_THEMES]} choice={choice} onChoose={(n) => { setTrying(null); setPrefs(chooseTheme(n)); }} />
      <SectionTitle>{t('lookDarkThemes')}</SectionTitle>
      <ThemeGrid names={[...DARK_THEMES, 'system']} choice={choice} onChoose={(n) => { setTrying(null); setPrefs(chooseTheme(n)); }} />

      <SectionTitle>{t('lookColors')}</SectionTitle>
      <Text style={[styles.note, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('lookColorsHint')}</Text>
      <Group style={styles.pad}>
        <ColorPicker label={t('lookTextColor')} value={p.readText} themeColor={themeText} swatches={TEXT_SWATCHES} onChange={chooseColor('readText')} />
        <View style={[styles.line, { backgroundColor: c.border }]} />
        <ColorPicker label={t('lookBgColor')} value={p.readBg} themeColor={themeBg} swatches={BG_SWATCHES} onChange={chooseColor('readBg')} />
        {look.custom ? (
          <View style={[styles.contrast, { flexDirection: row, borderTopColor: c.border }]}>
            <View style={[styles.badge, { backgroundColor: ratio >= 7 ? '#1f8a4c' : ratio >= 4.5 ? '#2a6fa8' : '#b42318' }]}>
              <Text style={styles.badgeText}>{ratio >= 7 ? t('lookEasy') : ratio >= 4.5 ? t('lookOk') : t('lookHard')}</Text>
            </View>
            <Text style={[styles.flex, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('lookContrast', { r: ratio.toFixed(1) })}</Text>
            {ratio < 7 ? <Button title={t('lookFix')} kind="soft" small onPress={() => setPrefs({ readText: ensureContrast(look.c.text, look.c.bg, 7) })} /> : null}
          </View>
        ) : null}
      </Group>
      {look.custom ? <Button title={t('lookResetColors')} kind="ghost" icon="close" onPress={() => setPrefs({ readText: '', readBg: '' })} /> : null}

      <SectionTitle>{t('lookFont')}</SectionTitle>
      <View style={[styles.fonts, { flexDirection: row }]}>
        {FONT_IDS.map((f) => <FontChoice key={f} font={f} arabic={arabic} selected={look.font === f} ready={boldReady} onPress={() => { setTrying(null); setPrefs({ readFont: f }); }} />)}
      </View>

      <SectionTitle>{t('textSize')}</SectionTitle>
      <Group style={styles.pad}>
        <Stepper icon="textSize" label={t('textSize')} value={`${Math.round(p.fontScale * 100)}%`} minus={() => setPrefs({ fontScale: Math.max(0.8, round(p.fontScale - 0.1)) })} plus={() => setPrefs({ fontScale: Math.min(1.8, round(p.fontScale + 0.1)) })} />
        <Stepper icon="scroll" label={t('lineSpacing')} value={`${Math.round(p.lineSpacing * 100)}%`} minus={() => setPrefs({ lineSpacing: Math.max(0.85, round(p.lineSpacing - 0.05)) })} plus={() => setPrefs({ lineSpacing: Math.min(1.6, round(p.lineSpacing + 0.05)) })} />
      </Group>

      <SectionTitle>{t('lookMargins')}</SectionTitle>
      <Segmented<MarginId> value={look.margin} onChange={(v) => setPrefs({ readMargin: v })} options={MARGIN_IDS.map((m) => ({ value: m, label: t(MARGIN_LABEL[m]) }))} />
      <SectionTitle>{t('lookPaper')}</SectionTitle>
      <Segmented<PaperPref> value={(PAPERS as string[]).includes(p.readPaper) ? (p.readPaper as PaperPref) : 'auto'} onChange={(v) => setPrefs({ readPaper: v })} options={PAPERS.map((x) => ({ value: x, label: t(PAPER_LABEL[x]) }))} />

      <View style={styles.reset}>
        <Button title={t('lookReset')} kind="ghost" icon="close" onPress={() => { setTrying(null); setPrefs({ ...LOOK_DEFAULTS, ...chooseTheme('classic') }); }} />
      </View>
    </Page>
  );
}

function ThemeGrid({ names, choice, onChoose }: { names: ThemeChoice[]; choice: ThemeChoice; onChoose: (n: ThemeChoice) => void }) {
  const rtl = useLang() === 'ar';
  return (
    <View style={[styles.themes, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      {names.map((n) => <ThemeTile key={n} name={n} selected={choice === n} onPress={() => onChoose(n)} />)}
    </View>
  );
}

function FontChoice({ font, arabic, selected, ready, onPress }: { font: FontId; arabic: boolean; selected: boolean; ready: boolean; onPress: () => void }) {
  const c = useTheme();
  const t = useT();
  const fam = fontFamily(font, arabic, 'bible');
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={t(FONT_LABEL[font])} style={({ pressed }) => [styles.font, { borderColor: selected ? c.tint : c.border, borderWidth: selected ? 2 : 1, backgroundColor: c.card, opacity: pressed ? 0.7 : 1 }]}>
      <Text style={[styles.fontSample, { color: c.text, fontFamily: fam === BOLD_ARABIC && !ready ? 'NotoNaskhArabic_500Medium' : fam }]}>{arabic ? 'أبجد' : 'Abc'}</Text>
      <Text style={{ color: selected ? c.tint : c.muted, fontSize: 12, fontWeight: selected ? '700' : '500' }}>{t(FONT_LABEL[font])}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sticky: { paddingBottom: 8, paddingTop: 4, gap: 8 },
  trying: { gap: 8 },
  tryingText: { fontWeight: '700', fontSize: 15 },
  tryingButtons: { gap: 10 },
  note: { fontSize: 13, lineHeight: 19, marginBottom: 8 },
  grid: { flexWrap: 'wrap', gap: 12 },
  themes: { flexWrap: 'wrap', gap: 6 },
  pad: { paddingHorizontal: 14 },
  line: { height: StyleSheet.hairlineWidth },
  contrast: { alignItems: 'center', gap: 10, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  badgeText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  fonts: { flexWrap: 'wrap', gap: 8 },
  font: { width: 64, height: 70, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 2 },
  fontSample: { fontSize: 20 },
  reset: { marginTop: 24 },
});
