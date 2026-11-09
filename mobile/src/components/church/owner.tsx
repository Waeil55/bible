// Pieces the owner's screens share: running a backend call with its error shown, asking for a line of text on every
// platform (Android has no Alert.prompt), and the menu of one church.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Button, Field } from '@/components/ui';
import { setChurchStatus, type Church } from '@/lib/church';
import type { Doc } from '@/lib/cloud';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { actionSheet } from './bits';

/** Runs a backend call: shows a spinner flag, then its message or its error; `after` reloads the page. */
export function useRun(title: string, after?: () => void) {
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await fn();
      if (done) Alert.alert(title, done);
      after?.();
    } catch (e) {
      Alert.alert(title, e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [title, after]);
  return { busy, run };
}

interface Ask { title: string; note?: string; placeholder?: string; action: string; then: (text: string) => void }

/** A small sheet asking for one line of text: returns the element to place on the page, and the function that opens it. */
export function useAskText(): [ReactNode, (a: Ask) => void] {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const [ask, setAsk] = useState<Ask | null>(null);
  const [text, setText] = useState('');
  const open = useCallback((a: Ask) => {
    setText('');
    setAsk(a);
  }, []);
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const element = (
    <Modal visible={Boolean(ask)} transparent animationType="fade" onRequestClose={() => setAsk(null)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.back}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setAsk(null)} accessibilityRole="button" accessibilityLabel={t('cancel')} />
        <View style={[styles.sheet, { backgroundColor: c.card, borderColor: c.border }]} accessibilityViewIsModal>
          <Text style={[styles.title, { color: c.text }, align]}>{ask?.title}</Text>
          {ask?.note ? <Text style={[styles.note, { color: c.muted }, align]}>{ask.note}</Text> : null}
          <Field value={text} onChangeText={setText} placeholder={ask?.placeholder} autoCapitalize="none" autoCorrect={false} autoFocus />
          <View style={[styles.buttons, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Button small title={ask?.action || ''} disabled={!text.trim()} onPress={() => {
              const a = ask;
              setAsk(null);
              a?.then(text.trim());
            }} />
            <Button small kind="ghost" title={t('cancel')} onPress={() => setAsk(null)} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
  return [element, open];
}

type Run = (fn: () => Promise<unknown>, done?: string) => Promise<void>;
type T = ReturnType<typeof useT>;

/** What the owner can do with one church, in any state. */
export function churchMenu(d: Doc<Church>, t: T, run: Run, askText: (a: Ask) => void) {
  const opts: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [
    { text: t('chOpenItem'), onPress: () => router.push({ pathname: '/church/[id]', params: { id: d.id } }) },
    { text: t('owManageChurch'), onPress: () => router.push({ pathname: '/church-admin', params: { id: d.id } }) },
  ];
  if (d.data.status !== 'active') opts.push({ text: t('chActivate'), onPress: () => void run(() => setChurchStatus(d.id, 'active'), t('chDone')) });
  if (d.data.status !== 'suspended') {
    opts.push({
      text: t('chSuspend'),
      style: 'destructive',
      onPress: () => askText({ title: d.data.name, note: t('chReason'), action: t('chSuspend'), then: (reason) => void run(() => setChurchStatus(d.id, 'suspended', reason), t('chDone')) }),
    });
  }
  opts.push({ text: t('cancel'), style: 'cancel' });
  actionSheet(d.data.name, opts);
}

const styles = StyleSheet.create({
  back: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 12, width: '100%', maxWidth: 480, alignSelf: 'center' },
  title: { fontSize: 17, fontWeight: '700' },
  note: { fontSize: 14, lineHeight: 20 },
  buttons: { gap: 8, flexWrap: 'wrap' },
});
