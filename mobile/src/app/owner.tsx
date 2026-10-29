// The platform owner's console (Task1 §9, §30): real counts, the paid-feature switches (and the budget guard's
// state), churches waiting for approval, church requests, YouTube channel requests, reports, pastor invitations,
// suspended churches, churches without a pastor, and the security log. Only an owner account sees any of it: the
// backend refuses everyone else.
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Share, StyleSheet, Switch, Text, View } from 'react-native';

import { actionSheet, ago } from '@/components/church/bits';
import { Button, ErrorView, Field, Group, Loading, Page, Row, SectionTitle } from '@/components/ui';
import {
  auditLog, churchRequests, churchesByStatus, claimOwner, createInvitation, isOwner, members, moderate, myInvitations, openReports,
  ownerOverview, platformConfig, resolveReport, reviewChurchRequest, setChurchStatus, setPlatformConfig, transferPastor, updateChurchAdmin,
  type Church, type ChurchRequest, type Invitation, type Overview, type Report,
} from '@/lib/church';
import { query, type Doc } from '@/lib/cloud';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';

export default function OwnerScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const session = useApp((s) => s.session);
  const [owner, setOwner] = useState(isOwner());
  const [o, setO] = useState<Overview | null>(null);
  const [cfg, setCfg] = useState<Record<string, number | boolean>>({});
  const [pending, setPending] = useState<Doc<Church>[]>([]);
  const [suspended, setSuspended] = useState<Doc<Church>[]>([]);
  const [noPastor, setNoPastor] = useState<Doc<Church>[]>([]);
  const [channels, setChannels] = useState<Doc<Church>[]>([]);
  const [requests, setRequests] = useState<Doc<ChurchRequest>[]>([]);
  const [reports, setReports] = useState<Doc<Report>[]>([]);
  const [invites, setInvites] = useState<Doc<Invitation>[]>([]);
  const [log, setLog] = useState<Doc<{ event: string; by: string; at: number; churchId?: string }>[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);

  const [now, setNow] = useState(0);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!owner) return;
    let live = true;
    fetchConsole().then(
      (r) => {
        if (!live) return;
        setO(r.overview);
        setCfg(r.config);
        setPending(r.pending);
        setSuspended(r.suspended);
        setRequests(r.requests);
        setReports(r.reports);
        setInvites(r.invites);
        setLog(r.log);
        setChannels(r.channels);
        setNoPastor(r.noPastor);
        setNow(Date.now());
        setError(null);
      },
      (e: unknown) => live && setError(e instanceof Error ? e : new Error(String(e))),
    );
    return () => {
      live = false;
    };
  }, [owner, tick]);
  const load = useCallback(() => setTick((x) => x + 1), []);

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await fn();
      if (done) Alert.alert(t('chOwner'), done);
      load();
    } catch (e) {
      Alert.alert(t('chOwner'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!session) return <Page><Text style={[{ color: c.text }, align]}>{t('chSignInFirst')}</Text><Button title={t('signIn')} onPress={() => router.push('/login')} /></Page>;
  if (!owner) {
    return (
      <Page>
        <Text style={[{ color: c.muted, marginBottom: 12, lineHeight: 22 }, align]}>{t('chOwner')}</Text>
        <Button title={t('chBecomeOwner')} icon="shield" onPress={() => void run(async () => { await claimOwner(); setOwner(isOwner()); })} disabled={busy} />
      </Page>
    );
  }
  if (error) return <ErrorView error={error} onRetry={load} />;
  if (!o) return <Loading />;

  const stat = (label: string, n: number | string) => (
    <View key={label} style={[styles.stat, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={{ color: c.tint, fontSize: 22, fontWeight: '800' }}>{n}</Text>
      <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>{label}</Text>
    </View>
  );
  const toggle = (key: 'uploadsEnabled' | 'aiEnabled' | 'youtubeSyncEnabled' | 'safeSearch', label: string) => (
    <Row key={key} title={label} right={<Switch value={cfg[key] !== false} onValueChange={(v) => void run(() => setPlatformConfig({ [key]: v }))} />} />
  );
  const churchMenu = (d: Doc<Church>) => {
    const opts = [];
    opts.push({ text: t('chOpenItem'), onPress: () => router.push({ pathname: '/church/[id]', params: { id: d.id } }) });
    if (d.data.status !== 'active') opts.push({ text: t('chActivate'), onPress: () => void run(() => setChurchStatus(d.id, 'active')) });
    if (d.data.status !== 'suspended') opts.push({ text: t('chSuspend'), style: 'destructive' as const, onPress: () => askReason((r) => run(() => setChurchStatus(d.id, 'suspended', r))) });
    opts.push({ text: t('rolePastor'), onPress: () => void pickPastor(d) });
    opts.push({ text: t('cancel'), style: 'cancel' as const });
    actionSheet(d.data.name, opts);
  };
  const askReason = (then: (reason: string) => unknown) => {
    if (Alert.prompt) Alert.prompt(t('chReason'), undefined, (r) => r && void then(r));
    else void then(t('chSuspend'));
  };
  const pickPastor = async (d: Doc<Church>) => {
    const ms = (await members(d.id, 'active').catch(() => [])).filter((m) => m.data.role !== 'pastor').slice(0, 8);
    actionSheet(t('rolePastor'), [...ms.map((m) => ({ text: m.data.displayName || m.data.uid.slice(0, 6), onPress: () => void run(() => transferPastor(d.id, m.data.uid), t('chDone')) })), { text: t('cancel'), style: 'cancel' as const }]);
  };
  const invState = (i: Invitation) => (i.status === 'used' ? t('chInvUsed') : i.status === 'revoked' ? t('chInvRevoked') : i.expiresAt < now ? t('chInvExpired') : t('chInvPending'));

  return (
    <Page>
      {busy ? <ActivityIndicator color={c.tint} /> : null}
      <View style={styles.grid}>
        {[
          stat(t('chActiveChurches'), o.churches.active), stat(t('chPendingChurches'), o.churches.pending), stat(t('chSuspendedChurches'), o.churches.suspended),
          stat(t('chUsers'), o.users), stat(t('chPastors'), o.pastors), stat(t('chTeachersN'), o.teachers),
          stat(t('chOpenReports'), o.openReports), stat(t('chRequests'), o.pendingRequests), stat(t('chInvitesWeek'), o.invitationsThisWeek),
          stat(t('chPostsWeek'), o.postsThisWeek), stat(t('chYtUnits'), o.youtube.unitsToday),
        ]}
      </View>
      {!o.youtube.apiKey ? <Text style={[{ color: c.muted, fontSize: 13, marginTop: 8 }, align]}>{t('chYtNoKey')}</Text> : null}

      <SectionTitle>{t('chSwitches')}</SectionTitle>
      {cfg.killSwitchAt ? <Text style={[styles.warn, { backgroundColor: c.chip, color: c.text }]}>{t('chKill')}</Text> : null}
      <Group>
        {toggle('uploadsEnabled', t('chUploads'))}
        {toggle('aiEnabled', t('chAI'))}
        {toggle('youtubeSyncEnabled', t('chYtSync'))}
        {toggle('safeSearch', 'SafeSearch')}
      </Group>

      <SectionTitle>{t('chPendingChurches')}</SectionTitle>
      <Group>
        {pending.length ? pending.map((d, i) => <Row key={d.id} icon="church" title={d.data.name} detail={[d.data.city, d.data.pastorName].filter(Boolean).join(' · ')} onPress={() => churchMenu(d)} last={i === pending.length - 1} />) : <Row title="—" last />}
      </Group>

      <SectionTitle>{t('chRequests')}</SectionTitle>
      <Group>
        {requests.length ? requests.map((d, i) => (
          <Row key={d.id} icon="mail" title={d.data.name} detail={[d.data.city, d.data.country, d.data.name_of_requester, d.data.email, d.data.contact].filter(Boolean).join(' · ')}
            onPress={() => actionSheet(d.data.name, [
              { text: t('chActivate'), onPress: () => void run(() => reviewChurchRequest(d.id, true), t('chDone')) },
              { text: t('chDecline'), style: 'destructive', onPress: () => void run(() => reviewChurchRequest(d.id, false)) },
              { text: t('cancel'), style: 'cancel' },
            ])} last={i === requests.length - 1} />
        )) : <Row title="—" last />}
      </Group>

      <SectionTitle>{t('chChannelRequests')}</SectionTitle>
      <Group>
        {channels.length ? channels.map((d, i) => (
          <Row key={d.id} icon="video" title={d.data.name} detail={d.data.youtubeRequest?.channelId}
            onPress={() => actionSheet(d.data.name, [
              { text: 'YouTube', onPress: () => router.push({ pathname: '/video', params: { channel: d.data.youtubeRequest!.channelId, title: d.data.name } }) },
              { text: t('chApproveChannel'), onPress: () => void run(() => updateChurchAdmin(d.id, { youtubeChannelId: d.data.youtubeRequest!.channelId }), t('chDone')) },
              { text: t('cancel'), style: 'cancel' },
            ])} last={i === channels.length - 1} />
        )) : <Row title="—" last />}
      </Group>

      <SectionTitle>{t('chReports')}</SectionTitle>
      <Group>
        {reports.length ? reports.map((d, i) => (
          <Row key={d.id} icon="flag" title={`${d.data.category} · ${d.data.target}`} detail={[d.data.note, ago(d.data.createdAt, lang)].filter(Boolean).join(' · ')}
            onPress={() => actionSheet(d.data.category, [
              ...(d.data.target.startsWith('posts/') ? [
                { text: t('chOpenItem'), onPress: () => router.push({ pathname: '/post/[id]', params: { id: d.data.target.split('/')[1] } }) },
                { text: t('chHide'), onPress: () => void run(() => moderate(d.data.target, 'hide')) },
                { text: t('chRemove'), style: 'destructive' as const, onPress: () => void run(() => moderate(d.data.target, 'remove')) },
              ] : [{ text: t('chOpenItem'), onPress: () => router.push({ pathname: '/church/[id]', params: { id: d.data.target.split('/')[1] } }) }]),
              { text: t('chDismiss'), onPress: () => void run(() => resolveReport(d.id)) },
              { text: t('cancel'), style: 'cancel' },
            ])} last={i === reports.length - 1} />
        )) : <Row title={t('chNoReports')} last />}
      </Group>

      <SectionTitle>{t('chInvitePastor')}</SectionTitle>
      <View style={{ gap: 10 }}>
        <Text style={[{ color: c.muted, fontSize: 13.5, lineHeight: 20 }, align]}>{t('chInviteNote')}</Text>
        <Field value={email} onChangeText={setEmail} placeholder={t('chInviteEmail')} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
        <Button small title={t('chInviteCreate')} icon="mail" disabled={busy || !email.includes('@')} onPress={() => void run(async () => {
          const r = await createInvitation('pastor', email.trim());
          await Share.share({ message: t('chInviteShareText', { email: email.trim(), link: r.link }) }).catch(() => undefined);
          setEmail('');
        })} />
        {invites.length ? (
          <Group>
            {invites.slice(0, 15).map((d, i) => <Row key={d.id} icon="mail" title={d.data.email} detail={`${d.data.kind === 'pastor' ? t('rolePastor') : t('roleTeacher')} · ${invState(d.data)}`} last={i === Math.min(invites.length, 15) - 1} />)}
          </Group>
        ) : null}
      </View>

      <SectionTitle>{t('chSuspendedChurches')}</SectionTitle>
      <Group>
        {suspended.length ? suspended.map((d, i) => <Row key={d.id} icon="church" title={d.data.name} onPress={() => churchMenu(d)} last={i === suspended.length - 1} />) : <Row title="—" last />}
      </Group>

      {noPastor.length ? (
        <>
          <SectionTitle>{t('chNeedsPastor')}</SectionTitle>
          <Group>
            {noPastor.map((d, i) => <Row key={d.id} icon="church" title={d.data.name} onPress={() => churchMenu(d)} last={i === noPastor.length - 1} />)}
          </Group>
        </>
      ) : null}

      <SectionTitle>{t('chAudit')}</SectionTitle>
      <Group>
        {log.map((d, i) => <Row key={d.id} title={d.data.event} detail={[d.data.churchId, d.data.at ? ago(d.data.at, lang) : ''].filter(Boolean).join(' · ')} last={i === log.length - 1} />)}
      </Group>
    </Page>
  );
}

/** Everything the owner console shows, read in parallel. */
async function fetchConsole() {
  const [overview, config, pending, suspended, requests, reports, invites, log, channels, noPastor] = await Promise.all([
    ownerOverview(), platformConfig(), churchesByStatus('pending'), churchesByStatus('suspended'), churchRequests(), openReports(), myInvitations(), auditLog(),
    query<Church>('churches', { where: [['youtubeRequest.channelId', '>', '']], limit: 30 }),
    query<Church>('churches', { where: [['needsPastor', '==', true]], limit: 30 }),
  ]);
  return { overview, config, pending, suspended, requests, reports, invites, log, channels, noPastor };
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { width: '31.5%', borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 10, alignItems: 'center', gap: 2 },
  warn: { borderRadius: 12, padding: 12, marginBottom: 10, textAlign: 'center' },
});
