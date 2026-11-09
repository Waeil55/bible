// Reporting a post, a comment or a church (Task1 §22). The report goes to the church's pastor and the platform owner;
// enough reports from different people hide the item until it is reviewed.
import { Text } from '@/components/ScaledText';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { Button, Field, Group, Page, Row } from '@/components/ui';
import { report, type ReportCategory } from '@/lib/church';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';

const CATS: [ReportCategory, 'chCatSpam' | 'chCatAbuse' | 'chCatImpersonation' | 'chCatMinor' | 'chCatIllegal' | 'chCatCopyright' | 'chCatOther'][] = [
  ['spam', 'chCatSpam'], ['abuse', 'chCatAbuse'], ['impersonation', 'chCatImpersonation'], ['minor-safety', 'chCatMinor'],
  ['illegal', 'chCatIllegal'], ['copyright', 'chCatCopyright'], ['other', 'chCatOther'],
];

export default function ReportScreen() {
  const { target } = useLocalSearchParams<{ target: string }>();
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const session = useApp((s) => s.session);
  const [cat, setCat] = useState<ReportCategory | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!session) {
    return (
      <Page>
        <Text style={{ color: c.text, textAlign: 'center', marginVertical: 20 }}>{t('chSignInFirst')}</Text>
        <Button title={t('signIn')} onPress={() => router.replace('/login')} />
      </Page>
    );
  }
  const send = async () => {
    if (!cat) return;
    setBusy(true);
    try {
      await report(String(target), cat, note);
      Alert.alert(t('chReport'), t('chReportSent'));
      router.back();
    } catch (e) {
      Alert.alert(t('chReport'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page>
      <Text style={[styles.title, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{t('chReportTitle')}</Text>
      <Group>
        {CATS.map(([k, label], i) => (
          <Row key={k} title={t(label)} onPress={() => setCat(k)} right={cat === k ? <Text style={{ color: c.tint, fontWeight: '800' }}>✓</Text> : <Text> </Text>} last={i === CATS.length - 1} />
        ))}
      </Group>
      <Field value={note} onChangeText={setNote} placeholder={t('chReportNote')} multiline maxLength={500} style={{ marginTop: 14, minHeight: 80 }} />
      <Button title={t('chSend')} icon="flag" onPress={() => void send()} disabled={!cat || busy} />
    </Page>
  );
}

const styles = StyleSheet.create({ title: { fontSize: 20, fontWeight: '800', marginBottom: 12 } });
