// Preferences: languages, theme, text, preferred pastor, offline copy, AI answers and privacy.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { ThemeStrip } from '@/components/LookParts';
import { PushCard } from '@/components/PushCard';
import { ReminderCard } from '@/components/ReminderCard';
import { Group, Page, Row, SectionTitle, Segmented } from '@/components/ui';
import { authorName, getBooks, getConfig } from '@/engine';
import { clearStored, prefetch, storedBytes } from '@/lib/api';
import { setAiChoice, useAiChoice } from '@/lib/consent';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { pushAvailable } from '@/lib/push';
import { remindersAvailable } from '@/lib/reminders';
import { setPrefs, setReadLang, setSameLang, useApp } from '@/lib/store';
import { bibleFont } from '@/lib/theme';
import type { Lang } from '@/lib/types';

const size = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);

export default function SettingsScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const prefs = useApp((s) => s.prefs);
  const session = useApp((s) => s.session);
  const [bytes, setBytes] = useState(() => storedBytes());
  const [progress, setProgress] = useState<number | null>(null);
  const aiChoice = useAiChoice();
  const authors = Object.keys(getConfig()?.authors || {});
  const langs = [{ value: 'ar' as Lang, label: 'العربية' }, { value: 'en' as Lang, label: 'English' }];

  const downloadAll = async () => {
    const rels = ['bible-text/ar.json', 'bible-text/en.json', ...getBooks().flatMap((b) => Array.from({ length: b.chapters }, (_, i) => `chapter/${encodeURIComponent(b.id)}/${i + 1}.json`))];
    setProgress(0);
    await prefetch(rels, (d, n) => setProgress(Math.round((100 * d) / n)));
    setProgress(null);
    setBytes(storedBytes());
  };

  return (
    <Page>
      <SectionTitle>{t('language')}</SectionTitle>
      <Group>
        <Row title={t('sameLang')} detail={t('sameLangHint')} right={<Switch value={prefs.sameLang} onValueChange={setSameLang} trackColor={{ true: c.tint, false: c.border }} />} last />
      </Group>
      {prefs.sameLang ? (
        <View style={styles.oneLang}>
          <Segmented value={prefs.readLang} onChange={(v) => setReadLang(v)} options={langs} />
        </View>
      ) : (
        <>
          <SectionTitle>{t('appLanguage')}</SectionTitle>
          <Segmented value={prefs.uiLang} onChange={(v) => setPrefs({ uiLang: v })} options={langs} />
          <SectionTitle>{t('readLanguage')}</SectionTitle>
          <Segmented value={prefs.readLang} onChange={(v) => setReadLang(v)} options={langs} />
          <SectionTitle>{t('explanationLang')}</SectionTitle>
          <Segmented value={prefs.exLang} onChange={(v) => setPrefs({ exLang: v })} options={langs} />
        </>
      )}

      <SectionTitle>{t('theme')}</SectionTitle>
      <ThemeStrip />
      <Group style={styles.below}>
        <Row icon="sparkles" title={t('lookTitle')} detail={t('lookOpen')} onPress={() => router.push('/reading')} last />
      </Group>

      <SectionTitle>{t('textSize')}</SectionTitle>
      <Group>
        <View style={[styles.stepper, { flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
          <Pressable onPress={() => setPrefs({ fontScale: Math.max(0.8, +(prefs.fontScale - 0.1).toFixed(2)) })} style={[styles.step, { backgroundColor: c.chip }]} accessibilityLabel="A-">
            <Text style={{ color: c.tint, fontSize: 16, fontWeight: '800' }}>A−</Text>
          </Pressable>
          <Text style={{ color: c.text, fontSize: 17 * prefs.fontScale, fontFamily: bibleFont(prefs.readLang === 'ar') }}>
            {prefs.readLang === 'ar' ? 'في البدء' : 'In the beginning'} · {Math.round(prefs.fontScale * 100)}%
          </Text>
          <Pressable onPress={() => setPrefs({ fontScale: Math.min(1.8, +(prefs.fontScale + 0.1).toFixed(2)) })} style={[styles.step, { backgroundColor: c.chip }]} accessibilityLabel="A+">
            <Text style={{ color: c.tint, fontSize: 20, fontWeight: '800' }}>A+</Text>
          </Pressable>
        </View>
        <Row title={t('verseNumbers')} right={<Switch value={prefs.verseNumbers} onValueChange={(v) => setPrefs({ verseNumbers: v })} trackColor={{ true: c.tint, false: c.border }} />} last />
      </Group>

      <SectionTitle>{t('appTextSize')}</SectionTitle>
      <Group>
        <View style={[styles.stepper, { flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
          <Pressable onPress={() => setPrefs({ uiFontScale: Math.max(0.9, +(prefs.uiFontScale - 0.1).toFixed(2)) })} style={[styles.step, { backgroundColor: c.chip }]} accessibilityLabel="A-">
            <Text style={{ color: c.tint, fontSize: 16, fontWeight: '800' }}>A−</Text>
          </Pressable>
          <Text style={{ color: c.text, fontSize: 17, fontFamily: bibleFont(prefs.readLang === 'ar') }}>{Math.round(prefs.uiFontScale * 100)}%</Text>
          <Pressable onPress={() => setPrefs({ uiFontScale: Math.min(1.5, +(prefs.uiFontScale + 0.1).toFixed(2)) })} style={[styles.step, { backgroundColor: c.chip }]} accessibilityLabel="A+">
            <Text style={{ color: c.tint, fontSize: 20, fontWeight: '800' }}>A+</Text>
          </Pressable>
        </View>
      </Group>

      <SectionTitle>{t('preferredPastor')}</SectionTitle>
      <Group>
        {authors.map((a, i) => (
          <Row key={a} title={authorName(a, lang)} onPress={() => setPrefs({ author: a })} right={prefs.author === a ? <Text style={{ color: c.tint, fontSize: 18 }}>✓</Text> : <View />} last={i === authors.length - 1} />
        ))}
      </Group>

      {pushAvailable && session ? (
        <>
          <SectionTitle>{t('chNotifications')}</SectionTitle>
          <PushCard />
        </>
      ) : null}

      {remindersAvailable ? (
        <>
          <SectionTitle>{t('rmTitle')}</SectionTitle>
          <ReminderCard />
        </>
      ) : null}

      <SectionTitle>{t('offline')}</SectionTitle>
      <Group>
        <Row icon="download" title={progress != null ? t('downloading', { p: progress }) : t('downloadBible')} detail={t('offlineSize', { s: size(bytes) })} onPress={progress != null ? undefined : () => void downloadAll()} />
        <Row icon="trash" title={t('clearCache')} danger onPress={() => { clearStored(); setBytes(0); }} last />
      </Group>

      <SectionTitle>{t('aiTitle')}</SectionTitle>
      <Group>
        <Row icon="sparkles" title={t('aiTitle')} right={<Switch value={aiChoice === 'yes'} onValueChange={(v) => setAiChoice(v ? 'yes' : 'no')} trackColor={{ true: c.tint, false: c.border }} />} last />
      </Group>
      <Text style={[styles.note, styles.below, { color: c.muted, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{t('aiNote')}</Text>

      <SectionTitle>{t('privacy')}</SectionTitle>
      <Group>
        <Row icon="lock" title={t('privacy')} onPress={() => router.push('/privacy')} last />
      </Group>
    </Page>
  );
}

const styles = StyleSheet.create({
  oneLang: { marginTop: 10 },
  stepper: { alignItems: 'center', justifyContent: 'space-between', padding: 12, gap: 10 },
  step: { width: 48, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 13, lineHeight: 19, marginBottom: 10 },
  below: { marginTop: 8 },
});
