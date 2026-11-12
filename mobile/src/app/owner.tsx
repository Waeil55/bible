// The platform owner's console (Task1 §9, §30): real counts, the state of the system, the switches and the emergency
// stop, everything waiting for a decision, and the way to every church, person, limit and log. Only an owner account
// sees any of it: the backend and the rules refuse everyone else. docs/OWNER.md is the complete guide.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, Share, StyleSheet, Switch, View, type LayoutChangeEvent, type ScrollView } from 'react-native';

import { actionSheet, ago } from '@/components/church/bits';
import { churchMenu, useAskText, useRun } from '@/components/church/owner';
import { Button, ErrorView, Field, Group, Loading, Page, Row, SectionTitle } from '@/components/ui';
import {
  allInvitations, auditLog, churchRequests, churchesByStatus, claimOwner, createInvitation, isOwner, moderate, openReports, ownerOverview,
  platformConfig, resolveReport, reviewChurchRequest, revokeInvitation, setPlatformConfig, updateChurchAdmin,
  type AuditLine, type Church, type ChurchRequest, type Invitation, type Overview, type Report,
} from '@/lib/church';
import { getDoc, query, type Doc } from '@/lib/cloud';
import { CONFIG } from '@/lib/config';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { eventNames } from '@/lib/i18n-owner';
import { useApp } from '@/lib/store';

const LINKS: [Parameters<ReturnType<typeof useT>>[0], string][] = [
  ['owLinkFirebase', 'https://console.firebase.google.com/project/askholybible/overview'],
  ['owLinkBilling', 'https://console.cloud.google.com/billing/budgets?project=askholybible'],
  ['owLinkMonitoring', 'https://console.cloud.google.com/monitoring/alerting?project=askholybible'],
  ['owLinkRender', 'https://dashboard.render.com'],
  ['owLinkCloudflare', 'https://dash.cloudflare.com'],
  ['owLinkOpenAI', 'https://platform.openai.com/usage'],
  ['owLinkExpo', 'https://expo.dev/accounts/waeil/projects/agape-bible'],
  ['owLinkPlay', 'https://play.google.com/console'],
  ['owLinkApple', 'https://appstoreconnect.apple.com'],
  ['owLinkGithub', 'https://github.com/Waeil55/bible'],
];

type Key = 'uploadsEnabled' | 'aiEnabled' | 'youtubeSyncEnabled' | 'safeSearch' | 'commentsEnabled' | 'churchRequestsEnabled' | 'pastorInvitedChurchNeedsApproval';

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
  const [invites, setInvites] = useState<Doc<Invitation & { inviterName?: string }>[]>([]);
  const [log, setLog] = useState<Doc<AuditLine>[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [email, setEmail] = useState('');
  const [ping, setPing] = useState<number | 'none' | null>(null);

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
    // Does the Helper's server answer, and how fast?
    const start = Date.now();
    fetch(`${CONFIG.helperUrl}/ping`).then(
      (r) => live && setPing(r.ok ? Date.now() - start : 'none'),
      () => live && setPing('none'),
    );
    return () => {
      live = false;
    };
  }, [owner, tick]);
  const load = useCallback(() => setTick((x) => x + 1), []);
  const { busy, run } = useRun(t('chOwner'), load);
  const [askSheet, askText] = useAskText();
  // where each section starts on the page, so a number at the top can scroll to its list
  // (a callback ref kept in state, and a plain object for the places: nothing here is read while drawing)
  const [scroller, setScroller] = useState<ScrollView | null>(null);
  const [places] = useState<Record<string, number>>(() => ({}));
  const mark = (name: string) => (e: LayoutChangeEvent) => { places[name] = e.nativeEvent.layout.y; };
  const scrollTo = (name: string) => scroller?.scrollTo({ y: Math.max(0, (places[name] ?? 0) - 8), animated: true });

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

  // each number opens (or scrolls to) the list it counts
  const stat = (label: string, n: number | string, open: () => void) => (
    <Pressable key={label} onPress={open} accessibilityRole="button" accessibilityLabel={`${label}: ${n}`}
      style={({ pressed }) => [styles.stat, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.6 : 1 }]}>
      <Text style={{ color: c.tint, fontSize: 22, fontWeight: '800' }}>{n}</Text>
      <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
  const churches = (status: Church['status']) => () => router.push({ pathname: '/owner-churches', params: { status } });
  const people = () => router.push('/owner-people');
  const toggle = (key: Key, label: string, last = false) => (
    <Row key={key} title={label} last={last} right={<Switch value={cfg[key] !== false} disabled={busy} onValueChange={(v) => void run(() => setPlatformConfig({ [key]: v }))} />} />
  );
  const setFrozen = (v: boolean) => {
    if (!v) return void run(() => setPlatformConfig({ networkFrozen: false }));
    Alert.alert(t('owFreeze'), t('owFreezeQ'), [
      { text: t('owStop'), style: 'destructive', onPress: () => void run(() => setPlatformConfig({ networkFrozen: true })) },
      { text: t('cancel'), style: 'cancel' },
    ]);
  };
  const menu = (d: Doc<Church>) => churchMenu(d, t, run, askText);
  const openPerson = (uid: string) => router.push({ pathname: '/owner-person', params: { uid } });
  const openAuthor = (target: string) => void run(async () => {
    const item = await getDoc<{ authorId?: string }>(target);
    if (item?.data.authorId && item.data.authorId !== 'deleted') openPerson(item.data.authorId);
  });
  const invState = (i: Invitation) => (i.status === 'used' ? t('chInvUsed') : i.status === 'revoked' ? t('chInvRevoked') : i.expiresAt < now ? t('chInvExpired') : t('chInvPending'));
  const invitesShown = invites.slice(0, 15);

  return (
    <Page ref={setScroller}>
      {askSheet}
      {busy ? <ActivityIndicator color={c.tint} /> : null}
      <View style={styles.grid}>
        {[
          stat(t('chActiveChurches'), o.churches.active, churches('active')), stat(t('chPendingChurches'), o.churches.pending, churches('pending')), stat(t('chSuspendedChurches'), o.churches.suspended, churches('suspended')),
          stat(t('chUsers'), o.users, people), stat(t('chPastors'), o.pastors, people), stat(t('chTeachersN'), o.teachers, people),
          stat(t('chOpenReports'), o.openReports, () => scrollTo('reports')), stat(t('chRequests'), o.pendingRequests, () => scrollTo('requests')), stat(t('owAccountsSuspended'), o.accountsSuspended, people),
          stat(t('chInvitesWeek'), o.invitationsThisWeek, () => scrollTo('invites')), stat(t('chPostsWeek'), o.postsThisWeek, () => scrollTo('reports')), stat(t('chYtUnits'), o.youtube.unitsToday, () => router.push('/owner-settings')),
        ]}
      </View>

      {cfg.networkFrozen === true ? <Text style={[styles.warn, styles.danger]}>{t('owFreezeOn')}</Text> : null}

      <SectionTitle>{t('owManage')}</SectionTitle>
      <Group>
        <Row icon="church" title={t('owChurches')} onPress={() => router.push('/owner-churches')} />
        <Row icon="people" title={t('owPeople')} onPress={() => router.push('/owner-people')} />
        <Row icon="settings" title={t('owSettings')} detail={o.announcement ? t('owAnnLive', { when: new Date(o.announcement.until || 0).toLocaleDateString(lang) }) : undefined} onPress={() => router.push('/owner-settings')} />
        <Row icon="history" title={t('owLog')} onPress={() => router.push('/owner-log')} last />
      </Group>

      <SectionTitle>{t('owSystem')}</SectionTitle>
      <Group>
        <Row icon="sparkles" title={t('owHelper')} detail={ping === null ? t('owChecking') : ping === 'none' ? t('owOffline') : t('owOnline', { ms: ping })} onPress={() => { setPing(null); load(); }} />
        <Row icon="flag" title={t('owBudget')} detail={o.billing ? t('owBudgetState', { cost: o.billing.cost, budget: o.billing.budget, currency: o.billing.currency, when: o.billing.at ? ago(o.billing.at, lang) : '' }) : t('owBudgetNone')} onPress={() => void Linking.openURL(LINKS[1][1])} />
        <Row icon="video" title={t('owYoutubeKey')} detail={o.youtube.apiKey ? t('owYes') : t('chYtNoKey')} onPress={() => router.push('/owner-settings')} />
        <Row icon="settings" title={t('owKeys')} detail={t('owSettings')} onPress={() => router.push('/owner-settings')} />
        {o.owners.map((p, i) => <Row key={p.uid} icon="shield" title={p.email || p.uid} detail={t('owOwners')} onPress={() => openPerson(p.uid)} last={i === o.owners.length - 1} />)}
      </Group>

      <SectionTitle>{t('chSwitches')}</SectionTitle>
      {cfg.killSwitchAt ? (
        <View style={{ gap: 8, marginBottom: 10 }}>
          <Text style={[styles.warn, { backgroundColor: c.chip, color: c.text, marginBottom: 0 }]}>{t('chKill')}</Text>
          <Text style={[{ color: c.muted, fontSize: 13 }, align]}>{t('owRestoreNote')}</Text>
          <Button small title={t('owRestoreAll')} disabled={busy} onPress={() => void run(() => setPlatformConfig({ uploadsEnabled: true, aiEnabled: true, youtubeSyncEnabled: true }))} />
        </View>
      ) : null}
      <Group>
        {toggle('aiEnabled', t('chAI'))}
        {toggle('uploadsEnabled', t('chUploads'))}
        {toggle('safeSearch', 'SafeSearch')}
        {toggle('youtubeSyncEnabled', t('chYtSync'))}
        {toggle('commentsEnabled', t('owComments'))}
        {toggle('churchRequestsEnabled', t('owChurchRequests'))}
        {toggle('pastorInvitedChurchNeedsApproval', t('owPastorApproval'))}
        <Row icon="lock" danger title={t('owFreeze')} detail={t('owFreezeHelp')} last right={<Switch value={cfg.networkFrozen === true} disabled={busy} onValueChange={setFrozen} />} />
      </Group>

      <SectionTitle>{t('chPendingChurches')}</SectionTitle>
      <Group>
        {pending.length ? pending.map((d, i) => <Row key={d.id} icon="church" title={d.data.name} detail={[d.data.city, d.data.pastorName].filter(Boolean).join(' · ')} onPress={() => menu(d)} last={i === pending.length - 1} />) : <Row title="—" last />}
      </Group>

      <View onLayout={mark('requests')}><SectionTitle>{t('chRequests')}</SectionTitle></View>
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

      <View onLayout={mark('reports')}><SectionTitle>{t('chReports')}</SectionTitle></View>
      <Group>
        {reports.length ? reports.map((d, i) => (
          <Row key={d.id} icon="flag" title={`${d.data.category} · ${d.data.target}`} detail={[d.data.note, ago(d.data.createdAt, lang)].filter(Boolean).join(' · ')}
            onPress={() => actionSheet(d.data.category, [
              ...(d.data.target.startsWith('posts/') ? [
                { text: t('chOpenItem'), onPress: () => router.push({ pathname: '/post/[id]', params: { id: d.data.target.split('/')[1] } }) },
                { text: t('chHide'), onPress: () => void run(() => moderate(d.data.target, 'hide')) },
                { text: t('chRemove'), style: 'destructive' as const, onPress: () => void run(() => moderate(d.data.target, 'remove')) },
                { text: t('owAuthor'), onPress: () => openAuthor(d.data.target) },
              ] : [{ text: t('chOpenItem'), onPress: () => router.push({ pathname: '/church/[id]', params: { id: d.data.target.split('/')[1] } }) }]),
              { text: t('owReporter'), onPress: () => openPerson(d.data.reporterId) },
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
      </View>

      {invitesShown.length ? (
        <>
          <View onLayout={mark('invites')}><SectionTitle>{t('owInvitations')}</SectionTitle></View>
          <Group>
            {invitesShown.map((d, i) => (
              <Row key={d.id} icon="mail" title={d.data.email}
                detail={[d.data.kind === 'pastor' ? t('rolePastor') : t('roleTeacher'), invState(d.data), d.data.churchName, d.data.inviterName ? t('owInvitedBy', { name: d.data.inviterName }) : ''].filter(Boolean).join(' · ')}
                onPress={d.data.status === 'pending' && d.data.expiresAt > now ? () => actionSheet(d.data.email, [{ text: t('chRevoke'), style: 'destructive', onPress: () => void run(() => revokeInvitation(d.id)) }, { text: t('cancel'), style: 'cancel' }]) : undefined}
                last={i === invitesShown.length - 1} />
            ))}
          </Group>
        </>
      ) : null}

      <SectionTitle>{t('chSuspendedChurches')}</SectionTitle>
      <Group>
        {suspended.length ? suspended.map((d, i) => <Row key={d.id} icon="church" title={d.data.name} onPress={() => menu(d)} last={i === suspended.length - 1} />) : <Row title="—" last />}
      </Group>

      {noPastor.length ? (
        <>
          <SectionTitle>{t('chNeedsPastor')}</SectionTitle>
          <Group>
            {noPastor.map((d, i) => <Row key={d.id} icon="church" title={d.data.name} onPress={() => menu(d)} last={i === noPastor.length - 1} />)}
          </Group>
        </>
      ) : null}

      <SectionTitle>{t('chAudit')}</SectionTitle>
      <Group>
        {log.map((d) => <Row key={d.id} title={eventNames[lang][d.data.event] || d.data.event} detail={d.data.at ? ago(d.data.at, lang) : undefined} onPress={d.data.by !== 'system' ? () => openPerson(d.data.uid || d.data.by) : undefined} />)}
        <Row icon="history" title={t('owLog')} onPress={() => router.push('/owner-log')} last />
      </Group>

      <SectionTitle>{t('owGuide')}</SectionTitle>
      <Text style={[{ color: c.muted, fontSize: 13.5, lineHeight: 20, marginBottom: 8 }, align]}>{t('owLinksHelp')}</Text>
      <Group>
        {LINKS.map(([label, url], i) => <Row key={url} icon="link" title={t(label)} onPress={() => void Linking.openURL(url)} last={i === LINKS.length - 1} />)}
      </Group>
    </Page>
  );
}

/** Everything the owner console shows, read in parallel. */
async function fetchConsole() {
  const [overview, config, pending, suspended, requests, reports, invites, log, channels, noPastor] = await Promise.all([
    ownerOverview(), platformConfig(), churchesByStatus('pending'), churchesByStatus('suspended'), churchRequests(), openReports(), allInvitations(), auditLog(undefined, 8),
    query<Church>('churches', { where: [['youtubeRequest.channelId', '>', '']], limit: 30 }),
    query<Church>('churches', { where: [['needsPastor', '==', true]], limit: 30 }),
  ]);
  return { overview, config, pending, suspended, requests, reports, invites, log, channels, noPastor };
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { width: '31.5%', borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 10, alignItems: 'center', gap: 2 },
  warn: { borderRadius: 12, padding: 12, marginBottom: 10, textAlign: 'center', overflow: 'hidden' },
  danger: { backgroundColor: '#c0392b', color: '#fff', marginTop: 12, fontWeight: '700' },
});
