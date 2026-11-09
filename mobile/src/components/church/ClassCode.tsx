// A class's join code on both sides: the teacher's card (see it, share it, copy it, make a new one of 4–6 digits) and
// the student's box (type the code, join). The code itself is checked on the server (joinClass), never in the app.
import { Text } from '@/components/ScaledText';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Share, StyleSheet, View } from 'react-native';

import { Button, Field, Segmented } from '@/components/ui';
import { classCode, codeDigits, joinClass, newClassCode, validCode, type ChurchClass, type CodeLength } from '@/lib/church';
import { CloudError } from '@/lib/cloud';
import { CONFIG } from '@/lib/config';
import { useLang, useT, useTheme } from '@/lib/hooks';
import type { StringKey } from '@/lib/i18n';

const LENGTHS: CodeLength[] = [4, 5, 6];

/** What to tell the reader when a code did not work, in their language. */
export function codeError(e: unknown, t: (k: StringKey, v?: Record<string, string | number>) => string): string {
  const code = e instanceof CloudError ? e.code : '';
  if (code === 'NOT_FOUND') return t('clCodeWrong');
  if (code === 'RESOURCE_EXHAUSTED') return t('clCodeTooMany');
  if (code === 'INVALID_ARGUMENT') return t('clCodeShape');
  if (code === 'not-deployed') return t('chNotDeployed');
  if (code === 'FAILED_PRECONDITION') return /closed/i.test((e as Error).message) ? t('clClosed') : t('clJoinChurchFirst');
  return e instanceof Error ? e.message : String(e);
}

/** The student's side: a box for the code. `onJoined` gets the class the code belongs to (it may be another one). */
export function JoinWithCode({ churchId, initial = '', onJoined }: { churchId: string; initial?: string; onJoined: (r: { classId: string; title: string; already: boolean }) => void }) {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const [code, setCode] = useState(codeDigits(initial).slice(0, 6));
  const [busy, setBusy] = useState(false);
  const join = async () => {
    if (busy) return;
    if (!validCode(code)) return Alert.alert(t('clHaveCode'), t('clCodeShape'));
    setBusy(true);
    try {
      const r = await joinClass(churchId, code);
      setCode('');
      onJoined(r);
    } catch (e) {
      Alert.alert(t('clHaveCode'), codeError(e, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={[st.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[st.head, { color: c.text }, align]}>{t('clHaveCode')}</Text>
      <Text style={[{ color: c.muted, lineHeight: 20 }, align]}>{t('clCodeHelp')}</Text>
      <View style={[st.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Field
          value={code}
          onChangeText={(v) => setCode(codeDigits(v).slice(0, 6))}
          placeholder={t('clCodePh')}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={6}
          autoCorrect={false}
          returnKeyType="go"
          onSubmitEditing={() => void join()}
          accessibilityLabel={t('clCode')}
          style={[st.input, { letterSpacing: code ? 6 : 0 }]}
        />
        {busy ? <ActivityIndicator color={c.tint} /> : <Button title={t('clJoinCode')} icon="check" onPress={() => void join()} disabled={!validCode(code)} />}
      </View>
    </View>
  );
}

/** The teacher's (and the pastor's) side: the class's code, to share; a new one stops the old one. */
export function CodeCard({ classId, k }: { classId: string; k: ChurchClass }) {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const [state, setState] = useState<{ code: string; length: CodeLength } | null | undefined>(undefined);
  const [length, setLength] = useState<CodeLength>(6);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let live = true;
    classCode(classId).then((s) => live && setState(s), () => live && setState(null));
    return () => {
      live = false;
    };
  }, [classId]);

  const make = async (n: CodeLength) => {
    setBusy(true);
    try {
      const r = await newClassCode(classId, n);
      setState({ code: r.code, length: n });
      setCopied(false);
    } catch (e) {
      Alert.alert(t('clCode'), e instanceof CloudError && e.code === 'not-deployed' ? t('chNotDeployed') : e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const renew = (n: CodeLength) =>
    Alert.alert(t('clNewCode'), t('clNewCodeQ'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('clNewCode'), onPress: () => void make(n) },
    ]);
  const share = (code: string) => {
    const link = `${CONFIG.siteUrl}m/classes?churchId=${encodeURIComponent(k.churchId)}&code=${code}`;
    void Share.share({ message: t('clShareText', { cls: k.title, church: k.churchName || '', code, link }) }).catch(() => undefined);
  };
  const copy = async (code: string) => {
    await Clipboard.setStringAsync(code).catch(() => undefined);
    setCopied(true);
  };

  const code = state?.code;
  return (
    <View style={[st.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[st.head, { color: c.text }, align]}>{t('clCode')}</Text>
      {state === undefined ? (
        <ActivityIndicator color={c.tint} />
      ) : code ? (
        <Text style={[st.code, { color: c.tint }]} selectable accessibilityLabel={`${t('clCode')}: ${code.split('').join(' ')}`}>{code}</Text>
      ) : (
        <Text style={[{ color: c.muted }, align]}>{t('clNoCode')}</Text>
      )}
      <Text style={[{ color: c.muted, fontSize: 13, lineHeight: 19 }, align]}>{t('clCodeFor')}</Text>
      <View style={[st.row, st.wrap, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        {code ? (
          <>
            <Button title={t('clShareCode')} icon="share" small onPress={() => share(code)} disabled={busy} />
            <Button title={copied ? t('copied') : t('clCopyCode')} icon={copied ? 'check' : 'copy'} kind="soft" small onPress={() => void copy(code)} disabled={busy} />
            <Button title={t('clNewCode')} icon="sync" kind="ghost" small onPress={() => renew(state!.length)} disabled={busy} />
          </>
        ) : state === null ? (
          <Button title={t('clMakeCode')} icon="plus" small onPress={() => void make(length)} disabled={busy} />
        ) : null}
        {busy ? <ActivityIndicator color={c.tint} /> : null}
      </View>
      {state !== undefined ? (
        <>
          <Text style={[{ color: c.muted, fontSize: 13, fontWeight: '600' }, align]}>{t('clCodeLength')}</Text>
          <Segmented
            value={state?.length ?? length}
            options={LENGTHS.map((n) => ({ value: n, label: t('clDigits', { n }) }))}
            onChange={(n) => (state ? n !== state.length && renew(n) : setLength(n))}
          />
        </>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  head: { fontSize: 17, fontWeight: '700' },
  row: { gap: 8, alignItems: 'center' },
  wrap: { flexWrap: 'wrap' },
  // minWidth 0: a web text box otherwise keeps its own width and pushes the button out of the card.
  input: { flex: 1, minWidth: 0, fontSize: 22, textAlign: 'center', writingDirection: 'ltr', fontVariant: ['tabular-nums'] },
  code: { fontSize: 40, fontWeight: '800', letterSpacing: 10, textAlign: 'center', writingDirection: 'ltr', fontVariant: ['tabular-nums'], paddingVertical: 4 },
});
