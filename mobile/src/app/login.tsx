// Sign in / create an account (Supabase). When accounts are not set up, the profile name is kept on the phone.
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button, Field, Page, Segmented } from '@/components/ui';
import { AuthError, signIn, signUp } from '@/lib/auth';
import { cloudConfigured } from '@/lib/config';
import { useT, useTheme } from '@/lib/hooks';
import { setProfile, signedIn, useApp } from '@/lib/store';

type Mode = 'in' | 'up';

export default function LoginScreen() {
  const c = useTheme();
  const t = useT();
  const profile = useApp((s) => s.profile);
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState(profile.name);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const cloud = cloudConfigured();

  const submit = async () => {
    setMessage('');
    if (!cloud) {
      setProfile({ name: name.trim() });
      router.back();
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim()) || password.length < 6) {
      setMessage(t('email') + ' / ' + t('password') + ' (6+)');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'in') {
        await signedIn(await signIn(email, password));
        router.back();
      } else {
        const s = await signUp(email, password, name || email.split('@')[0]);
        if (name.trim()) setProfile({ name: name.trim() });
        if (s) {
          await signedIn(s);
          router.back();
        } else {
          setMessage(t('checkEmail'));
          setMode('in');
        }
      }
    } catch (e) {
      setMessage(e instanceof AuthError || e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Page>
        <View style={styles.head}>
          <Avatar name={name} size={76} />
          <Text style={[styles.title, { color: c.text }]}>{cloud ? (mode === 'in' ? t('signIn') : t('signUp')) : t('profile')}</Text>
          {!cloud ? <Text style={[styles.sub, { color: c.muted }]}>{t('cloudOff')}</Text> : null}
        </View>
        {cloud ? (
          <Segmented value={mode} onChange={setMode} options={[{ value: 'in' as Mode, label: t('signIn') }, { value: 'up' as Mode, label: t('signUp') }]} />
        ) : null}
        <View style={styles.form}>
          {mode === 'up' || !cloud ? <Field value={name} onChangeText={setName} placeholder={t('name')} autoComplete="name" textContentType="name" /> : null}
          {cloud ? (
            <>
              <Field value={email} onChangeText={setEmail} placeholder={t('email')} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
              <Field value={password} onChangeText={setPassword} placeholder={t('password')} secureTextEntry autoComplete={mode === 'in' ? 'current-password' : 'new-password'} textContentType={mode === 'in' ? 'password' : 'newPassword'} />
            </>
          ) : null}
          {busy ? <ActivityIndicator color={c.tint} /> : <Button title={cloud ? (mode === 'in' ? t('signIn') : t('signUp')) : t('save')} onPress={() => void submit()} />}
          {message ? <Text style={[styles.message, { color: message === t('checkEmail') ? c.tint : '#c0392b' }]}>{message}</Text> : null}
        </View>
      </Page>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: 8, marginBottom: 16 },
  title: { fontSize: 24, fontWeight: '800' },
  sub: { fontSize: 14, textAlign: 'center', lineHeight: 21, paddingHorizontal: 10 },
  form: { gap: 12, marginTop: 16 },
  message: { textAlign: 'center', fontSize: 14, lineHeight: 20 },
});
