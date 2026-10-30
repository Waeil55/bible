// Opening a class (churchId) or editing one (id): its name, what it is about, when it meets, and who may join — any
// member of the church at once, or with the teacher's approval. The server checks the role and every field again.
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';

import { Button, ErrorView, Field, Loading, Segmented, SectionTitle, wide } from '@/components/ui';
import { createClass, getChurch, getClass, updateClass, type ChurchClass } from '@/lib/church';
import { useLang, useT, useTheme } from '@/lib/hooks';

export default function ClassEditScreen() {
  const params = useLocalSearchParams<{ churchId?: string; id?: string }>();
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const [churchName, setChurchName] = useState<string | null>(null);
  const [churchId, setChurchId] = useState(params.churchId ? String(params.churchId) : '');
  const [error, setError] = useState<Error | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [schedule, setSchedule] = useState('');
  const [access, setAccess] = useState<ChurchClass['access']>('approval');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      if (params.id) {
        const k = await getClass(String(params.id));
        if (!k) throw new Error(t('chUnavailable'));
        if (!live) return;
        setChurchId(k.data.churchId);
        setTitle(k.data.title);
        setDescription(k.data.description || '');
        setSchedule(k.data.schedule || '');
        setAccess(k.data.access);
        setChurchName(k.data.churchName || '');
      } else {
        const ch = await getChurch(String(params.churchId));
        if (!ch) throw new Error(t('chUnavailable'));
        if (live) setChurchName(ch.data.name);
      }
    })().catch((e: unknown) => live && setError(e instanceof Error ? e : new Error(String(e))));
    return () => {
      live = false;
    };
  }, [params.id, params.churchId, t]);

  if (error) return <ErrorView error={error} />;
  if (churchName === null) return <Loading />;

  const save = async () => {
    if (!title.trim()) return;
    setBusy(true);
    try {
      if (params.id) {
        await updateClass(String(params.id), { title: title.trim(), description: description.trim(), schedule: schedule.trim(), access });
        router.back();
      } else {
        const id = await createClass(churchId, churchName, { title, description, schedule, access });
        router.replace({ pathname: '/class/[id]', params: { id } });
      }
    } catch (e) {
      setBusy(false);
      Alert.alert(params.id ? t('clEditTitle') : t('clNew'), e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: params.id ? t('clEditTitle') : t('clNew') }} />
      <ScrollView contentContainerStyle={[st.pad, wide]} keyboardShouldPersistTaps="handled">
        {churchName ?<Text style={{ color: c.muted, textAlign: rtl ? 'right' : 'left' }}>{churchName}</Text> : null}
        <Field value={title} onChangeText={setTitle} placeholder={t('clName')} maxLength={120} />
        <Field value={schedule} onChangeText={setSchedule} placeholder={t('clSchedule')} maxLength={200} />
        <Field value={description} onChangeText={setDescription} placeholder={t('clDescription')} multiline maxLength={3000} style={{ minHeight: 110, textAlignVertical: 'top' }} />
        <SectionTitle>{t('clAccess')}</SectionTitle>
        <Segmented value={access} onChange={setAccess} options={[{ value: 'approval' as const, label: t('clAccessApproval') }, { value: 'open' as const, label: t('clAccessOpen') }]} />
        {busy ? <ActivityIndicator color={c.tint} /> : <Button title={t('clSaveClass')} icon="check" onPress={() => void save()} disabled={!title.trim()} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  pad: { padding: 16, gap: 12, paddingBottom: 48 },
});
