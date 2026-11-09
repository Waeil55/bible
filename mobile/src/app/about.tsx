// About the app: what it is, where the texts come from, and links to the website and the stores.
import { Text } from '@/components/ScaledText';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Image, Linking, StyleSheet, View } from 'react-native';

import { Group, Page, Row, SectionTitle } from '@/components/ui';
import { authorName, getConfig } from '@/engine';
import { CONFIG } from '@/lib/config';
import { useLang, useT, useTheme } from '@/lib/hooks';

const SOURCES = [
  { name: 'St-Takla.org', url: 'https://st-takla.org/' },
  { name: 'Coptic Treasures Project', url: 'https://ml.coptic-treasures.com/' },
  { name: "Easton's Bible Dictionary (CCEL)", url: 'https://ccel.org/ccel/easton/ebd2' },
  { name: 'Treasury of Scripture Knowledge, Nave\'s Topical Bible, Strong\'s dictionaries (CrossWire)', url: 'https://www.crosswire.org/sword/modules/' },
  { name: 'Bible texts with Strong\'s numbers (eBible.org)', url: 'https://ebible.org/' },
  { name: 'Free classic books (Project Gutenberg)', url: 'https://www.gutenberg.org/' },
  { name: 'Scanned books (Internet Archive)', url: 'https://archive.org/' },
  { name: 'History of the Patriarchs, Chronicle of John of Nikiu (tertullian.org)', url: 'https://www.tertullian.org/fathers/' },
  { name: 'LibriVox', url: 'https://librivox.org/' },
];

export default function AboutScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const authors = Object.keys(getConfig()?.authors || {});
  return (
    <Page>
      <View style={styles.head}>
        <Image source={require('../../assets/images/logo.png')} style={styles.logo} />
        <Text style={[styles.name, { color: c.text, fontFamily: rtl ? 'Amiri_700Bold' : 'CrimsonPro_600SemiBold' }]}>{t('appName')}</Text>
        <Text style={{ color: c.muted }}>{`${t('version')} ${Constants.expoConfig?.version ?? '1.0.0'}`}</Text>
      </View>
      <Text style={[styles.text, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{t('aboutText')}</Text>

      <SectionTitle>{t('preferredPastor')}</SectionTitle>
      <Group>
        {authors.map((a, i) => <Row key={a} icon="sparkles" title={authorName(a, lang)} last={i === authors.length - 1} />)}
      </Group>

      <SectionTitle>{t('sources')}</SectionTitle>
      <Group>
        {SOURCES.map((s, i) => <Row key={s.url} icon="link" title={s.name} onPress={() => void Linking.openURL(s.url)} last={i === SOURCES.length - 1} />)}
      </Group>

      <SectionTitle>{t('downloadApp')}</SectionTitle>
      <Group>
        <Row icon="globe" title={t('website')} detail={CONFIG.siteUrl.replace(/^https?:\/\//, '')} onPress={() => void Linking.openURL(CONFIG.siteUrl)} />
        <Row icon="download" title="App Store" onPress={() => void Linking.openURL(CONFIG.iosUrl)} />
        <Row icon="download" title="Google Play" onPress={() => void Linking.openURL(CONFIG.androidUrl)} last />
      </Group>

      <SectionTitle>{t('contact')}</SectionTitle>
      <Group>
        <Row icon="send" title={CONFIG.contactEmail} onPress={() => void Linking.openURL(`mailto:${CONFIG.contactEmail}`)} />
        <Row icon="info" title={t('support')} detail={CONFIG.supportUrl.replace(/^https?:\/\//, '')} onPress={() => void Linking.openURL(CONFIG.supportUrl)} />
        <Row icon="lock" title={t('privacy')} onPress={() => router.push('/privacy')} last />
      </Group>
    </Page>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: 6, marginBottom: 14 },
  logo: { width: 96, height: 96, borderRadius: 22 },
  name: { fontSize: 28 },
  text: { fontSize: 16, lineHeight: 25 },
});
