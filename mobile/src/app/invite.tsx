// Opening an invitation (Task1 §10): from a link (askholybible://invite?i=…&t=…, or the website's invite page) or
// pasted by hand. The backend checks that it is unused, unexpired, not cancelled and meant for this (confirmed) email;
// a pastor then fills in their church, a teacher simply accepts. A forwarded link is useless to anyone else.
import { Text } from '@/components/ScaledText';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { Button, Field, Page, SectionTitle } from '@/components/ui';
import { sendVerification } from '@/lib/auth';
import { choose, parseInviteLink, previewInvitation, redeemInvitation } from '@/lib/church';
import { claims, idToken } from '@/lib/cloud';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { signOut, useApp } from '@/lib/store';

type Preview = Awaited<ReturnType<typeof previewInvitation>>;
/** A pastor invitation founds a new church (its details asked here), unless it is to serve an existing one. */
const founds = (p: Preview) => p.kind === 'pastor' && p.newChurch !== false;

export default function InviteScreen() {
  const params = useLocalSearchParams<{ i?: string; t?: string }>();
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const session = useApp((s) => s.session);
  const [link, setLink] = useState('');
  const [inv, setInv] = useState<{ id: string; token: string } | null>(params.i && params.t ? { id: String(params.i), token: String(params.t) } : null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: '', city: '', country: '', language: lang, about: '' });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const uid = session?.userId;
  const renewed = useRef(false);
  const [checking, setChecking] = useState(false);

  /** Asks the backend about the invitation; `renew` first swaps the sign-in token for a fresh one (see below). */
  const look = async (renew: boolean): Promise<Preview | null> => {
    if (!inv) return null;
    if (renew) await idToken(true, true).catch(() => undefined);
    try {
      const p = await previewInvitation(inv.id, inv.token);
      setError('');
      setPreview(p);
      return p;
    } catch (e) {
      setPreview(null);
      setError(e instanceof Error ? e.message : String(e));
      return null;
    }
  };

  // The sign-in token says whether the email is confirmed as it was when the token was made, and the app renews it
  // only when it runs out (up to an hour). A pastor who confirmed the email and came straight back was still told to
  // confirm it, and could not accept, so the first look uses a fresh token whenever the old one says "not confirmed".
  useEffect(() => {
    if (!inv || !uid) return;
    const renew = !renewed.current && claims().email_verified !== true;
    renewed.current = true;
    void look(renew);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inv, uid]);

  /** "I have confirmed my email": a fresh token, then the invitation again. */
  const confirmed = async () => {
    setChecking(true);
    const p = await look(true);
    setChecking(false);
    if (p && p.state === 'valid' && p.forYou && !p.emailVerified) Alert.alert(t('chAccept'), t('notVerified'));
  };

  const resend = async () => {
    if (!session) return;
    try {
      await sendVerification(session);
      Alert.alert(t('resendVerify'), t('chInviteVerifyTo', { email: session.email }));
    } catch (e) {
      Alert.alert(t('resendVerify'), e instanceof Error ? e.message : String(e));
    }
  };

  const accept = async () => {
    if (!inv || !preview) return;
    setBusy(true);
    try {
      const r = await redeemInvitation(inv.id, inv.token, founds(preview) ? f : undefined);
      choose(r.churchId);
      Alert.alert(t('chAccept'), r.role === 'pastor' ? `${t('chWelcomePastor')}${r.churchStatus === 'pending' ? `\n${t('chWaitApproval')}` : ''}` : t('chWelcomeTeacher'));
      router.replace({ pathname: '/church/[id]', params: { id: r.churchId } });
    } catch (e) {
      Alert.alert(t('chAccept'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!inv) {
    return (
      <Page>
        <Field value={link} onChangeText={setLink} placeholder={t('chPasteLink')} autoCapitalize="none" autoCorrect={false} />
        {error ? <Text style={[styles.err, align]}>{error}</Text> : null}
        <Button title={t('chOpenInvite')} icon="mail" onPress={() => {
          const p = parseInviteLink(link);
          if (p) setInv(p);
          else setError(t('chInviteBadLink'));
        }} />
      </Page>
    );
  }
  if (!session) {
    return (
      <Page>
        <Text style={[styles.text, { color: c.text }, align]}>{t('chInviteSignIn')}</Text>
        <Button title={t('signIn')} onPress={() => router.push('/login')} />
      </Page>
    );
  }
  if (error) return <Page><Text style={[styles.err, align]}>{error}</Text></Page>;
  if (!preview) return <Page><ActivityIndicator color={c.tint} /></Page>;

  const role = preview.kind === 'pastor' ? t('rolePastor') : t('roleTeacher');
  const states = { used: t('chInvUsed'), revoked: t('chInvRevoked'), expired: t('chInvExpired'), valid: '' };
  return (
    <Page>
      <Text style={[styles.title, { color: c.text }, align]}>{t('chInviteFor', { name: preview.inviterName, role })}</Text>
      {preview.churchName ? <Text style={[{ color: c.muted }, align]}>{t('chInviteAt', { church: preview.churchName })}</Text> : null}
      {preview.state !== 'valid' ? (
        <Text style={[styles.err, align]}>{states[preview.state]}</Text>
      ) : !preview.forYou ? (
        // Usually the link was opened on a phone signed in to someone else's account (or the person signed up with
        // another address): say which account this is and let them switch without losing the link.
        <View style={{ gap: 10 }}>
          <Text style={[styles.err, align]}>{t('chInviteWrongEmail', { hint: preview.emailHint })}</Text>
          <Text style={[{ color: c.muted }, align]}>{t('chInviteSignedAs', { email: session.email })}</Text>
          <Button title={t('chInviteSwitch')} icon="logout" kind="soft" onPress={() => void signOut()} />
        </View>
      ) :!preview.emailVerified ? (
        // (the address is shown in full: a typo in it is why a confirmation email never arrives)
        <View style={{ gap: 10 }}>
          <Text style={[styles.err, align]}>{t('chInviteVerifyTo', { email: session.email })}</Text>
          {checking ? (
            <ActivityIndicator color={c.tint} />
          ) : (
            <>
              <Button title={t('chInviteConfirmed')} icon="check" onPress={() => void confirmed()} />
              <Button title={t('resendVerify')} icon="send" kind="soft" onPress={() => void resend()} />
            </>
          )}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {founds(preview) ? (
            <>
              <SectionTitle>{t('chChurchDetails')}</SectionTitle>
              <Field value={f.name} onChangeText={set('name')} placeholder={t('chChurchName')} maxLength={120} />
              <Field value={f.city} onChangeText={set('city')} placeholder={t('chCity')} maxLength={80} />
              <Field value={f.country} onChangeText={set('country')} placeholder={t('chCountry')} maxLength={80} />
              <Field value={f.language} onChangeText={set('language')} placeholder={t('chLanguage')} maxLength={8} autoCapitalize="none" />
              <Field value={f.about} onChangeText={set('about')} placeholder={t('chAboutField')} multiline maxLength={2000} style={{ minHeight: 90 }} />
            </>
          ) : null}
          {busy ? <ActivityIndicator color={c.tint} /> : <Button title={t('chAccept')} icon="check" onPress={() => void accept()} disabled={founds(preview) && !f.name.trim()} />}
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 21, fontWeight: '800', marginBottom: 6 },
  text: { fontSize: 16, lineHeight: 24, marginBottom: 14 },
  err: { color: '#c0392b', fontSize: 15, lineHeight: 22, marginVertical: 12 },
});
