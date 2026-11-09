import { Text } from '@/components/ScaledText';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { Button, Group, Segmented, SectionTitle } from '@/components/ui';
import { useBoldArabic } from '@/components/Reading';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { FONT_IDS, fontFamily, type FontId } from '@/lib/look';
import { completeSetup, setPrefs, setReadLang, useApp } from '@/lib/store';
import type { Lang } from '@/lib/types';
import type { StringKey } from '@/lib/i18n';

const SIZES = [1, 1.15, 1.3];
const SAMPLE = { ar: 'في البدء خلق الله السموات والأرض', en: 'In the beginning God created the heavens and the earth.' };
const FONT_NAMES: Record<FontId, StringKey> = { book: 'fnBook', print: 'fnPrint', manuscript: 'fnManuscript', modern: 'fnModern', bold: 'fnBold' };

export function FirstRun() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const prefs = useApp((s) => s.prefs);
  useBoldArabic(prefs.readLang === 'ar' && prefs.readFont === 'bold');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const fonts: { value: FontId; label: string }[] = FONT_IDS.map((value) => ({ value, label: t(FONT_NAMES[value]) }));

  const finish = async () => {
    setSaving(true);
    setError(false);
    try {
      await completeSetup({ sameLang: true, uiLang: prefs.readLang, exLang: prefs.readLang });
    } catch (e) {
      console.error('Saving first-run choices failed:', e);
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.title, { color: c.text, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{t('onboardingTitle')}</Text>
        <Text style={[styles.subtitle, { color: c.muted, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{t('onboardingSubtitle')}</Text>

        <SectionTitle>{t('language')}</SectionTitle>
        <Segmented<Lang>
          value={prefs.readLang}
          onChange={setReadLang}
          options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]}
        />

        <SectionTitle>{t('setupFont')}</SectionTitle>
        <View style={styles.fontGrid}>
          {fonts.map((font) => {
            const selected = prefs.readFont === font.value;
            return (
              <Pressable
                key={font.value}
                onPress={() => setPrefs({ readFont: font.value })}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={[styles.fontCard, { backgroundColor: selected ? c.chip : c.card, borderColor: selected ? c.tint : c.border }]}>
                <Text style={[styles.fontLabel, { color: selected ? c.tint : c.text }]}>{font.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <SectionTitle>{t('setupAppSize')}</SectionTitle>
        <View style={[styles.sizes, { backgroundColor: c.chip, flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
          {SIZES.map((scale) => {
            const selected = prefs.uiFontScale === scale;
            return (
              <Pressable
                key={scale}
                onPress={() => setPrefs({ uiFontScale: scale })}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={[styles.sizeChoice, selected && { backgroundColor: c.card }]}>
                <Text style={{ color: selected ? c.tint : c.muted, fontSize: 15 * scale, fontWeight: selected ? '700' : '500' }}>{Math.round(scale * 100)}%</Text>
              </Pressable>
            );
          })}
        </View>

        <SectionTitle>{t('setupPreview')}</SectionTitle>
        <Group style={styles.preview}>
          <Text style={{ color: c.text, fontSize: 20 * prefs.fontScale, lineHeight: 34 * prefs.fontScale, fontFamily: fontFamily(prefs.readFont as FontId, prefs.readLang === 'ar', 'bible'), textAlign: prefs.readLang === 'ar' ? 'right' : 'left' }}>
            {SAMPLE[prefs.readLang]}
          </Text>
        </Group>

        {error ? <Text style={[styles.error, { color: '#b42318' }]}>{t('setupSaveFailed')}</Text> : null}
        <Button title={saving ? t('loading') : t('setupContinue')} onPress={() => void finish()} disabled={saving} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { width: '100%', maxWidth: 620, alignSelf: 'center', padding: 22, paddingBottom: 36 },
  title: { fontSize: 28, fontWeight: '800', marginBottom: 8 },
  subtitle: { fontSize: 16, lineHeight: 24, marginBottom: 14 },
  fontGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  fontCard: { minWidth: '30%', flexGrow: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 12, paddingVertical: 13, paddingHorizontal: 8 },
  fontLabel: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  sizes: { borderRadius: 12, padding: 4, gap: 4 },
  sizeChoice: { flex: 1, minHeight: 46, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  preview: { padding: 16, marginBottom: 18 },
  error: { marginBottom: 12, textAlign: 'center' },
});
