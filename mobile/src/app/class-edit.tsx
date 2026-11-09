// Opening a class or a meeting (churchId, kind) or editing one (id): what it is — a Sunday school class whose students
// join with a code, or a meeting open to every member of the church — its name, when it meets and what it is about.
// The kind is chosen once, when it is opened. The server checks the role and every field again.
import { Text } from '@/components/ScaledText';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, ErrorView, Field, Loading, Segmented, SectionTitle, wide } from '@/components/ui';
import { classKind, createClass, getChurch, getClass, updateClass, type ClassKind, type CodeLength } from '@/lib/church';
import { useLang, useT, useTheme } from '@/lib/hooks';

export default function ClassEditScreen() {
  const params = useLocalSearchParams<{ churchId?: string; id?: string; kind?: string }>();
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const editing = Boolean(params.id);
  const [churchName, setChurchName] = useState<string | null>(null);
  const [churchId, setChurchId] = useState(params.churchId ? String(params.churchId) : '');
  const [error, setError] = useState<Error | null>(null);
  const [kind, setKind] = useState<ClassKind>(params.kind === 'meeting' ? 'meeting' : 'class');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [schedule, setSchedule] = useState('');
  const [codeLength, setCodeLength] = useState<CodeLength>(6);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      if (params.id) {
        const k = await getClass(String(params.id));
        if (!k) throw new Error(t('clUnavailable'));
        if (!live) return;
        setChurchId(k.data.churchId);
        setKind(classKind(k.data));
        setTitle(k.data.title);
        setDescription(k.data.description || '');
        setSchedule(k.data.schedule || '');
        setChurchName(k.data.churchName || '');
      } else {
        const ch = await getChurch(String(params.churchId));
        if (!ch) throw new Error(t('chChurchUnavailable'));
        if (live) setChurchName(ch.data.name);
      }
    })().catch((e: unknown) => live && setError(e instanceof Error ? e : new Error(String(e))));
    return () => {
      live = false;
    };
  }, [params.id, params.churchId, t]);

  if (error) return <ErrorView error={error} />;
  if (churchName === null) return <Loading />;

  const meeting = kind === 'meeting';
  const heading = editing ? (meeting ? t('clEditMeeting') : t('clEditTitle')) : meeting ? t('clNewMeeting') : t('clNew');
  const save = async () => {
    if (!title.trim()) return;
    setBusy(true);
    try {
      if (params.id) {
        await updateClass(String(params.id), { title: title.trim(), description: description.trim(), schedule: schedule.trim() });
        router.back();
      } else {
        const r = await createClass(churchId, churchName, { title, description, schedule, kind }, codeLength);
        router.replace({ pathname: '/class/[id]', params: { id: r.id } });
      }
    } catch (e) {
      setBusy(false);
      Alert.alert(heading, e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: heading }} />
      <ScrollView contentContainerStyle={[st.pad, wide]} keyboardShouldPersistTaps="handled">
        {churchName ? <Text style={[{ color: c.muted }, align]}>{churchName}</Text> : null}
        <SectionTitle>{t('clKind')}</SectionTitle>
        {editing ? (
          <View style={[st.kind, { backgroundColor: c.chip, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Icon name={meeting ? 'people' : 'book'} color={c.tint} size={20} />
            <Text style={[{ color: c.text, fontWeight: '700', flex: 1 }, align]}>{meeting ? t('clKindMeeting') : t('clKindClass')}</Text>
          </View>
        ) : (
          <Segmented value={kind} onChange={setKind} options={[{ value: 'class' as const, label: t('clKindClass') }, { value: 'meeting' as const, label: t('clKindMeeting') }]} />
        )}
        <Text style={[{ color: c.muted, lineHeight: 20 }, align]}>{meeting ? t('clKindMeetingHint') : t('clKindClassHint')}</Text>
        <Field value={title} onChangeText={setTitle} placeholder={meeting ? t('clMeetingName') : t('clName')} maxLength={120} />
        <Field value={schedule} onChangeText={setSchedule} placeholder={t('clSchedule')} maxLength={200} />
        <Field value={description} onChangeText={setDescription} placeholder={t('clDescription')} multiline maxLength={3000} style={{ minHeight: 110, textAlignVertical: 'top' }} />
        {!editing && !meeting ? (
          <>
            <SectionTitle>{t('clCodeLength')}</SectionTitle>
            <Segmented value={codeLength} onChange={setCodeLength} options={([4, 5, 6] as CodeLength[]).map((n) => ({ value: n, label: t('clDigits', { n }) }))} />
          </>
        ) : null}
        {busy ? <ActivityIndicator color={c.tint} /> : <Button title={meeting ? t('clSaveMeeting') : t('clSaveClass')} icon="check" onPress={() => void save()} disabled={!title.trim()} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  pad: { padding: 16, gap: 12, paddingBottom: 48 },
  kind: { borderRadius: 12, padding: 12, gap: 10, alignItems: 'center' },
});
