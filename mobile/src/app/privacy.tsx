// The privacy policy, in the app's language (src/lib/privacy.json; the website's privacy.html is made from the same text).
import { Text } from '@/components/ScaledText';
import { Stack } from 'expo-router';
import { Linking, StyleSheet } from 'react-native';

import { Group, Page, Row, SectionTitle } from '@/components/ui';
import { CONFIG } from '@/lib/config';
import { useLang, useT, useTheme } from '@/lib/hooks';
import privacy from '@/lib/privacy.json';

export default function PrivacyScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const doc = privacy[lang];
  const align = { textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' } as const;
  return (
    <Page>
      <Stack.Screen options={{ title: t('privacy') }} />
      <Text style={[styles.updated, align, { color: c.muted }]}>{doc.updated}</Text>
      <Text style={[styles.text, align, { color: c.text }]}>{doc.intro}</Text>
      {doc.sections.map((s) => (
        <Section key={s.h} title={s.h} paragraphs={s.p} color={c.text} align={align} />
      ))}
      <SectionTitle>{t('contact')}</SectionTitle>
      <Group>
        <Row icon="send" title={CONFIG.contactEmail} onPress={() => void Linking.openURL(`mailto:${CONFIG.contactEmail}`)} />
        <Row icon="globe" title={t('website')} detail={CONFIG.privacyUrl.replace(/^https?:\/\//, '')} onPress={() => void Linking.openURL(CONFIG.privacyUrl)} last />
      </Group>
    </Page>
  );
}

function Section({ title, paragraphs, color, align }: { title: string; paragraphs: string[]; color: string; align: { textAlign: 'right' | 'left'; writingDirection: 'rtl' | 'ltr' } }) {
  return (
    <>
      <SectionTitle>{title}</SectionTitle>
      {paragraphs.map((p) => (
        <Text key={p.slice(0, 40)} selectable style={[styles.text, align, { color }]}>
          {p.replace('{contact}', CONFIG.contactEmail)}
        </Text>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  updated: { fontSize: 13, marginBottom: 8 },
  text: { fontSize: 16, lineHeight: 25, marginBottom: 10 },
});
