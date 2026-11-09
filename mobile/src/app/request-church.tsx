// A church without an invitation asks the platform owner (Task1 §10, "Public church requests"). Nothing is created
// until the owner approves it.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { Button, Field, Page } from '@/components/ui';
import { requestChurch } from '@/lib/church';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';

export default function RequestChurchScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const session = useApp((s) => s.session);
  const [f, setF] = useState({ name: '', city: '', country: '', language: lang, about: '', contact: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const send = async () => {
    if (!session) return router.push('/login');
    setBusy(true);
    try {
      await requestChurch(f);
      Alert.alert(t('chRequest'), t('chRequestSent'));
      router.back();
    } catch (e) {
      Alert.alert(t('chRequest'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page>
      <Text style={[styles.intro, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('chRequestIntro')}</Text>
      <Field value={f.name} onChangeText={set('name')} placeholder={t('chChurchName')} maxLength={120} />
      <Field value={f.city} onChangeText={set('city')} placeholder={t('chCity')} maxLength={80} />
      <Field value={f.country} onChangeText={set('country')} placeholder={t('chCountry')} maxLength={80} />
      <Field value={f.language} onChangeText={set('language')} placeholder={t('chLanguage')} maxLength={8} autoCapitalize="none" />
      <Field value={f.about} onChangeText={set('about')} placeholder={t('chAboutField')} multiline maxLength={2000} style={{ minHeight: 90 }} />
      <Field value={f.contact} onChangeText={set('contact')} placeholder={t('chRequestContact')} maxLength={300} />
      <Button title={session ? t('chSend') : t('signIn')} icon="send" onPress={() => void send()} disabled={busy || (Boolean(session) && !f.name.trim())} />
    </Page>
  );
}

const styles = StyleSheet.create({ intro: { fontSize: 15, lineHeight: 22, marginBottom: 12 } });
