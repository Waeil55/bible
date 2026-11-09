// One account, for the owner: its state, churches, what it wrote and its lines in the log, and everything that can be
// done to it. The backend checks each action again and writes it to the security log.
import { Text } from '@/components/ScaledText';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { ago } from '@/components/church/bits';
import { useAskText, useRun } from '@/components/church/owner';
import { ErrorView, Group, Loading, Page, Row, SectionTitle } from '@/components/ui';
import * as auth from '@/lib/auth';
import { ownerAccount, ownerPerson, type AccountAction, type PersonDetail } from '@/lib/church';
import { myUid } from '@/lib/cloud';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { eventNames } from '@/lib/i18n-owner';

export default function OwnerPersonScreen() {
  const { uid: raw } = useLocalSearchParams<{ uid: string }>();
  const uid = String(raw);
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const align = { textAlign: lang === 'ar' ? ('right' as const) : ('left' as const) };
  const [p, setP] = useState<PersonDetail | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((x) => x + 1), []);
  const { busy, run } = useRun(t('owPersonPage'), reload);
  const [askSheet, askText] = useAskText();

  useEffect(() => {
    let live = true;
    ownerPerson(uid).then(
      (r) => {
        if (!live) return;
        setP(r);
        setError(null);
      },
      (e: unknown) => live && setError(e instanceof Error ? e : new Error(String(e))),
    );
    return () => {
      live = false;
    };
  }, [uid, tick]);

  if (error) return <ErrorView error={error} onRetry={reload} />;
  if (!p) return <Loading />;

  const self = uid === myUid();
  const act = (action: AccountAction) => run(async () => {
    const r = await ownerAccount(uid, action);
    if (r.count != null) Alert.alert(p.email || t('owPersonPage'), t('owItems', { n: r.count }));
  }, action === 'signOut' || action === 'confirmEmail' ? t('chDone') : undefined);
  const sure = (title: string, message: string, button: string, then: () => void) => Alert.alert(title, message, [
    { text: button, style: 'destructive', onPress: then },
    { text: t('cancel'), style: 'cancel' },
  ]);
  const roleName = (role: string) => (role === 'pastor' ? t('rolePastor') : role === 'teacher' ? t('roleTeacher') : t('roleMember'));
  const stateName = (status: string) => (status === 'banned' ? t('chBannedLabel') : status === 'pending' ? t('chPendingMembers') : '');

  return (
    <Page>
      {askSheet}
      <View style={styles.head}>
        <Text style={[{ color: c.text, fontSize: 21, fontWeight: '800' }, align]}>{p.name || p.email || p.uid}</Text>
        {p.email ? <Text selectable style={[{ color: c.muted }, align]}>{p.email}</Text> : null}
        <Text selectable style={[{ color: c.muted, fontSize: 12 }, align]}>{t('owId')}: {p.uid}</Text>
        {busy ? <ActivityIndicator color={c.tint} /> : null}
      </View>
      {p.suspended ? <Text style={[styles.warn, { backgroundColor: '#c0392b', color: '#fff' }]}>{[t('owSuspended'), p.suspendedReason].filter(Boolean).join(' · ')}</Text> : null}
      {self ? <Text style={[styles.warn, { backgroundColor: c.chip, color: c.text }]}>{t('owSelf')}</Text> : null}

      <Group>
        <Row title={p.verified ? t('owVerified') : t('owUnverified')} detail={p.owner ? t('owOwnerBadge') : undefined} />
        <Row title={t('owJoined')} detail={p.createdAt ? `${new Date(p.createdAt).toLocaleDateString(lang)} · ${ago(p.createdAt, lang)}` : '—'} />
        <Row title={t('owLastSeen')} detail={p.lastSignIn ? `${new Date(p.lastSignIn).toLocaleDateString(lang)} · ${ago(p.lastSignIn, lang)}` : t('owNever')} />
        <Row title={`${t('owPosts')}: ${p.posts} · ${t('owCommentsN')}: ${p.comments} · ${t('owReportsFiled')}: ${p.reportsFiled}`} last />
      </Group>

      <SectionTitle>{t('owTheirChurches')}</SectionTitle>
      <Group>
        {p.churches.length ? p.churches.map((m, i) => (
          <Row key={m.churchId} icon="church" title={m.name || m.churchId} detail={[roleName(m.role), stateName(m.status)].filter(Boolean).join(' · ')}
            onPress={() => router.push({ pathname: '/church-admin', params: { id: m.churchId } })} last={i === p.churches.length - 1} />
        )) : <Row title={t('owNoChurches')} last />}
      </Group>

      {!self ? (
        <>
          <SectionTitle>{t('owActions')}</SectionTitle>
          <Group>
            {p.email ? <Row icon="mail" title={t('owResetPassword')} onPress={() => void run(() => auth.resetPassword(p.email), t('owResetSent', { email: p.email }))} /> : null}
            {p.email && !p.verified ? <Row icon="check" title={t('owConfirmEmail')} onPress={() => void act('confirmEmail')} /> : null}
            <Row icon="logout" title={t('owSignOut')} onPress={() => void act('signOut')} />
            {!p.owner ? <Row icon="hide" title={t('owHide')} onPress={() => sure(t('owHide'), t('owHideQ'), t('chHide'), () => void act('hideContent'))} /> : null}
            <Row icon="eye" title={t('owShow')} onPress={() => void act('showContent')} />
            {p.owner ? <Row icon="shield" danger title={t('owRemoveOwner')} onPress={() => sure(t('owRemoveOwner'), t('owRemoveOwnerQ'), t('chRemove'), () => void act('removeOwner'))} /> : null}
            {!p.owner && !p.suspended ? (
              <Row icon="lock" danger title={t('owSuspendAccount')} onPress={() => askText({
                title: t('owSuspendAccount'), note: t('owSuspendQ'), placeholder: t('owReason'), action: t('owSuspendAccount'),
                then: (reason) => void run(() => ownerAccount(uid, 'suspend', { reason }), t('chDone')),
              })} />
            ) : null}
            {p.suspended ? <Row icon="check" title={t('owRestoreAccount')} onPress={() => void run(() => ownerAccount(uid, 'restore'), t('chDone'))} /> : null}
            {!p.owner ? (
              <Row icon="trash" danger title={t('owDelete')} last onPress={() => askText({
                title: t('owDelete'), note: `${t('owDeleteHelp')}\n${p.email || p.uid}`, placeholder: t('owDeleteConfirm'), action: t('owDelete'),
                then: (confirm) => void run(async () => {
                  await ownerAccount(uid, 'delete', { confirm });
                  Alert.alert(p.email || t('owPersonPage'), t('owDeleted'));
                  router.back();
                }),
              })} />
            ) : <Row title="—" last />}
          </Group>
        </>
      ) : null}

      <SectionTitle>{t('owActivity')}</SectionTitle>
      <Group>
        {p.activity.length ? p.activity.map((l, i) => (
          <Row key={l.id} title={eventNames[lang][l.event] || l.event} detail={[l.reason, l.at ? ago(l.at, lang) : ''].filter(Boolean).join(' · ')} last={i === p.activity.length - 1} />
        )) : <Row title={t('owNoActivity')} last />}
      </Group>
    </Page>
  );
}

const styles = StyleSheet.create({
  head: { gap: 4, marginBottom: 12 },
  warn: { borderRadius: 12, padding: 12, marginBottom: 10, textAlign: 'center', overflow: 'hidden', fontWeight: '600' },
});
