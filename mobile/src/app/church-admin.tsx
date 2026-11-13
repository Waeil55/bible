// The pastor's console for their own church (Task1 §11, §30): its profile and logo, who joins, members and teachers,
// invitations, the YouTube channel and reports about its content. Every action is checked by the backend against the
// pastor's real role in this church; another church's console is refused.
import { Text } from '@/components/ScaledText';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Share, StyleSheet, View } from 'react-native';

import { ChurchAvatar, actionSheet, ago } from '@/components/church/bits';
import { Button, ErrorView, Field, Group, Loading, Page, Row, SectionTitle, Segmented } from '@/components/ui';
import {
  churchInvitations, churchReports, createInvitation, getChurch, isOwner, members, moderate, myInvitations, myMembership, proposeChannel, refreshVideos, resolveReport,
  revokeInvitation, setMember, transferPastor, updateChurch, updateChurchAdmin, type Church, type Invitation, type Membership, type Report,
} from '@/lib/church';
import { myUid, upload, type Doc } from '@/lib/cloud';
import { CONFIG } from '@/lib/config';
import { useLang, useT, useTheme } from '@/lib/hooks';

export default function ChurchAdminScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const churchId = String(id);
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const align = { textAlign: rtl ? ('right' as const) : ('left' as const) };
  const [church, setChurch] = useState<Church | null>(null);
  const [people, setPeople] = useState<Doc<Membership>[]>([]);
  const [invites, setInvites] = useState<Doc<Invitation>[]>([]);
  const [reports, setReports] = useState<Doc<Report>[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [form, setForm] = useState<Partial<Church>>({});
  // The platform owner manages any church from here, through owner-only backend calls.
  const owner = isOwner();
  const [teacherMode, setTeacherMode] = useState(false);
  const [adminChurchId, setAdminChurchId] = useState('');
  const [email, setEmail] = useState('');
  const [channel, setChannel] = useState('');
  const [busy, setBusy] = useState(false);

  const [now, setNow] = useState(0);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    fetchAdmin(churchId).then(
      (r) => {
        if (!live) return;
        setTeacherMode(r.teacherMode);
        setAdminChurchId(churchId);
        setChurch(r.church);
        setForm({ ...(owner ? { name: r.church.name } : {}), about: r.church.about, city: r.church.city, country: r.church.country, language: r.church.language, website: r.church.website || '', contact: r.church.contact || '', joinPolicy: r.church.joinPolicy });
        setPeople(r.people);
        setInvites(r.invites);
        setReports(r.reports);
        setNow(Date.now());
        setError(null);
      },
      (e: unknown) => live && setError(e instanceof Error ? e : new Error(String(e))),
    );
    return () => {
      live = false;
    };
  }, [churchId, tick, owner]);
  const load = useCallback(() => setTick((x) => x + 1), []);

  if (error) return <ErrorView error={error} onRetry={load} />;
  if (!church || adminChurchId !== churchId) return <Loading />;

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await fn();
      if (done) Alert.alert(church.name, done);
      load();
    } catch (e) {
      Alert.alert(church.name, e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const set = (k: keyof Church) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const saveProfile = () => run(() => (owner ? updateChurchAdmin(churchId, form) : updateChurch(churchId, form)), t('chDone'));
  /** The channel id in what is pasted: the id itself or a youtube.com/channel/UC… address. */
  const channelId = channel.trim().match(/(?:^|\/channel\/)(UC[A-Za-z0-9_-]{22})(?:$|[/?#])/)?.[1];
  const changeLogo = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: true, aspect: [1, 1], exif: false });
    if (r.canceled) return;
    await run(async () => {
      const small = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: 512 } }], { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG });
      await upload(`churchAssets/${churchId}/logo.jpg`, small.uri, 'image/jpeg');
      const bucket = CONFIG.firebase.storageBucket;
      await updateChurch(churchId, { logoURL: `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(`churchAssets/${churchId}/logo.jpg`)}?alt=media&v=${Date.now()}` });
    });
  };
  // 'coPastor': one more pastor of this church (a church may have several); 'pastor': a pastor who founds a new church
  const invite = (kind: 'pastor' | 'coPastor' | 'teacher') => run(async () => {
    const r = await createInvitation(kind === 'teacher' ? 'teacher' : 'pastor', email.trim(), kind === 'pastor' ? undefined : churchId);
    setEmail('');
    await Share.share({ message: t('chInviteShareText', { email: email.trim(), link: r.link }) }).catch(() => undefined);
  });
  const confirmMemberAction = (m: Membership, action: 'ban' | 'unban') => {
    const name = m.displayName || m.uid.slice(0, 6);
    Alert.alert(t(action === 'ban' ? 'chBan' : 'chUnban'), t(action === 'ban' ? 'chBanQ' : 'chUnbanQ', { name }), [
      { text: t('cancel'), style: 'cancel' },
      { text: t(action === 'ban' ? 'chBan' : 'chUnban'), style: action === 'ban' ? 'destructive' : undefined, onPress: () => void run(() => setMember(churchId, m.uid, action)) },
    ]);
  };
  const personMenu = (d: Doc<Membership>) => {
    const m = d.data;
    if (teacherMode) {
      if (m.role !== 'member' || !['active', 'banned'].includes(m.status)) return;
      actionSheet(m.displayName || m.uid.slice(0, 6), [
        { text: t(m.status === 'banned' ? 'chUnban' : 'chBan'), style: m.status === 'active' ? 'destructive' : undefined, onPress: () => confirmMemberAction(m, m.status === 'banned' ? 'unban' : 'ban') },
        { text: t('cancel'), style: 'cancel' },
      ]);
      return;
    }
    const opts = [];
    if (owner) {
      opts.push({ text: t('owPersonPage'), onPress: () => router.push({ pathname: '/owner-person', params: { uid: m.uid } }) });
      if (m.status === 'active' && m.uid !== church.pastorUid) opts.push({ text: t('owMakePastor'), onPress: () => void run(() => transferPastor(churchId, m.uid), t('chDone')) });
    }
    if (m.role === 'pastor') {
      // another of the church's pastors: the lead pastor or the owner may make them a member or remove them
      // (the lead pastor changes only through the owner's "make pastor")
      if ((owner || myUid() === church.pastorUid) && m.uid !== church.pastorUid && m.uid !== myUid()) {
        const name = m.displayName || m.uid.slice(0, 6);
        opts.push({ text: t('chMakeMember'), onPress: () => void run(() => setMember(churchId, m.uid, 'makeMember')) });
        opts.push({
          text: t('chRemoveMember'), style: 'destructive' as const, onPress: () => Alert.alert(t('chRemoveMember'), t('chRemovePastorQ', { name }), [
            { text: t('cancel'), style: 'cancel' },
            { text: t('chRemoveMember'), style: 'destructive', onPress: () => void run(() => setMember(churchId, m.uid, 'remove')) },
          ]),
        });
      }
      if (!opts.length) return;
      actionSheet(m.displayName || m.uid.slice(0, 6), [...opts, { text: t('cancel'), style: 'cancel' as const }]);
      return;
    }
    if (m.status === 'pending') opts.push({ text: t('chApprove'), onPress: () => void run(() => setMember(churchId, m.uid, 'approve')) });
    if (m.status === 'active' && m.role === 'member') opts.push({ text: t('chMakeTeacher'), onPress: () => void run(() => setMember(churchId, m.uid, 'makeTeacher')) });
    if (m.status === 'active' && m.role === 'teacher') opts.push({ text: t('chMakeMember'), onPress: () => void run(() => setMember(churchId, m.uid, 'makeMember')) });
    if (m.status === 'banned') opts.push({ text: t('chUnban'), onPress: () => confirmMemberAction(m, 'unban') });
    else opts.push({ text: t('chBan'), style: 'destructive' as const, onPress: () => confirmMemberAction(m, 'ban') });
    opts.push({ text: t('chRemoveMember'), style: 'destructive' as const, onPress: () => void run(() => setMember(churchId, m.uid, 'remove')) });
    opts.push({ text: t('cancel'), style: 'cancel' as const });
    actionSheet(m.displayName || m.uid.slice(0, 6), opts);
  };
  const roleLabel = (m: Membership) => (m.status === 'banned' ? t('chBannedLabel') : m.status === 'pending' ? t('chPendingMembers') : m.role === 'pastor' ? (m.uid === church.pastorUid ? t('chLeadPastor') : t('rolePastor')) : m.role === 'teacher' ? t('roleTeacher') : t('roleMember'));
  const invState = (i: Invitation) => (i.status === 'used' ? t('chInvUsed') : i.status === 'revoked' ? t('chInvRevoked') : i.expiresAt < now ? t('chInvExpired') : t('chInvPending'));
  const pending = people.filter((p) => p.data.status === 'pending');
  // (the church's pastors are listed too, except yourself; a church may have several)
  const others = people.filter((p) => p.data.status !== 'pending' && (owner || p.data.uid !== myUid()));
  const manageable = people.filter((p) => p.data.role === 'member' && (p.data.status === 'active' || p.data.status === 'banned'));

  if (teacherMode) {
    return (
      <Page>
        <View style={[styles.head, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <ChurchAvatar church={church} size={56} />
          <View style={{ flex: 1 }}>
            <Text style={[{ color: c.text, fontSize: 20, fontWeight: '800' }, align]}>{church.name}</Text>
            <Text style={[{ color: c.muted }, align]}>{t('chManageMembersHint')}</Text>
          </View>
          {busy ? <ActivityIndicator color={c.tint} /> : null}
        </View>
        <SectionTitle>{t('chManageMembers')}</SectionTitle>
        <Group>
          {manageable.length ? manageable.map((p, i) => (
            <Row key={p.id} icon="person" title={p.data.displayName || p.data.uid.slice(0, 6)} detail={roleLabel(p.data)} onPress={() => personMenu(p)} last={i === manageable.length - 1} />
          )) : <Row title="—" last />}
        </Group>
      </Page>
    );
  }

  return (
    <Page>
      <View style={[styles.head, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <ChurchAvatar church={church} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={[{ color: c.text, fontSize: 20, fontWeight: '800' }, align]}>{church.name}</Text>
          <Text style={[{ color: c.muted }, align]}>{[t('chMembers', { n: church.memberCount || 0 }), t('chTeachers', { n: church.teacherCount || 0 })].join(' · ')}</Text>
        </View>
        {busy ? <ActivityIndicator color={c.tint} /> : null}
      </View>
      {church.status === 'pending' ? <Text style={[styles.note, { backgroundColor: c.chip, color: c.text }]}>{t('chStatusPending')}</Text> : null}

      <SectionTitle>{t('chProfileEdit')}</SectionTitle>
      <View style={{ gap: 10 }}>
        {owner ? <Field value={form.name} onChangeText={set('name')} placeholder={t('owChurchName')} maxLength={120} /> : <Button title={t('chLogo')} icon="photo" kind="soft" small onPress={() => void changeLogo()} />}
        <Field value={form.about} onChangeText={set('about')} placeholder={t('chAboutField')} multiline maxLength={2000} style={{ minHeight: 90 }} />
        <Field value={form.city} onChangeText={set('city')} placeholder={t('chCity')} maxLength={80} />
        <Field value={form.country} onChangeText={set('country')} placeholder={t('chCountry')} maxLength={80} />
        <Field value={form.language} onChangeText={set('language')} placeholder={t('chLanguage')} maxLength={8} autoCapitalize="none" />
        <Field value={form.website} onChangeText={set('website')} placeholder={t('chWebsite')} maxLength={300} autoCapitalize="none" keyboardType="url" />
        <Field value={form.contact} onChangeText={set('contact')} placeholder={t('chContact')} maxLength={200} />
        <Text style={[{ color: c.muted, fontWeight: '700' }, align]}>{t('chJoinPolicy')}</Text>
        <Segmented value={form.joinPolicy || 'approval'} onChange={(v) => setForm((f) => ({ ...f, joinPolicy: v }))} options={[{ value: 'approval' as const, label: t('chJoinApproval') }, { value: 'open' as const, label: t('chJoinOpen') }]} />
        <Button title={t('save')} onPress={() => void saveProfile()} disabled={busy} />
      </View>

      {pending.length ? (
        <>
          <SectionTitle>{t('chPendingMembers')}</SectionTitle>
          <Group>
            {pending.map((p, i) => (
              <Row key={p.id} icon="person" title={p.data.displayName || p.data.uid.slice(0, 6)} detail={p.data.createdAt ? ago(p.data.createdAt, lang) : undefined} onPress={() => personMenu(p)} last={i === pending.length - 1} />
            ))}
          </Group>
        </>
      ) : null}

      <SectionTitle>{t('chAllMembers')}</SectionTitle>
      <Group>
        {others.length ? others.map((p, i) => (
          <Row key={p.id} icon={p.data.role === 'teacher' ? 'shield' : 'person'} title={p.data.displayName || p.data.uid.slice(0, 6)} detail={roleLabel(p.data)} onPress={() => personMenu(p)} last={i === others.length - 1} />
        )) : <Row title="—" last />}
      </Group>

      <SectionTitle>{t('chInvitesSent')}</SectionTitle>
      <View style={{ gap: 10 }}>
        <Text style={[{ color: c.muted, fontSize: 13.5, lineHeight: 20 }, align]}>{t('chInviteNote')}</Text>
        <Field value={email} onChangeText={setEmail} placeholder={t('chInviteEmail')} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
        <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button small title={t('chInviteTeacher')} icon="mail" onPress={() => void invite('teacher')} disabled={busy || !email.includes('@')} />
          {church.status === 'active' ? <Button small title={t('chInviteCoPastor')} icon="mail" onPress={() => void invite('coPastor')} disabled={busy || !email.includes('@')} /> : null}
          {church.status === 'active' ? <Button small kind="soft" title={t('chInvitePastor')} icon="mail" onPress={() => void invite('pastor')} disabled={busy || !email.includes('@')} /> : null}
        </View>
        {invites.length ? (
          <Group>
            {invites.map((d, i) => (
              <Row key={d.id} icon="mail" title={d.data.email} detail={`${d.data.kind === 'pastor' ? t('rolePastor') : t('roleTeacher')} · ${invState(d.data)}`}
                onPress={d.data.status === 'pending' && d.data.expiresAt > now ? () => actionSheet(d.data.email, [{ text: t('chRevoke'), style: 'destructive', onPress: () => void run(() => revokeInvitation(d.id)) }, { text: t('cancel'), style: 'cancel' }]) : undefined}
                last={i === invites.length - 1} />
            ))}
          </Group>
        ) : null}
      </View>

      <SectionTitle>{t('chYoutubeChannel')}</SectionTitle>
      <View style={{ gap: 10 }}>
        <Text style={[{ color: c.muted, fontSize: 13.5, lineHeight: 20 }, align]}>{t('chYoutubeIntro')}</Text>
        {church.youtubeChannelId ? <Text style={[{ color: c.text }, align]}>{t('chChannelOk')}: {church.youtubeChannelId}</Text> : null}
        {church.youtubeRequest ? <Text style={[{ color: c.muted }, align]}>{t('chChannelPending')}: {church.youtubeRequest.channelId}</Text> : null}
        <Field value={channel} onChangeText={setChannel} placeholder="https://www.youtube.com/channel/UC…" autoCapitalize="none" autoCorrect={false} />
        {owner ? (
          <>
            {church.youtubeRequest ? <Button small title={t('owApproveNow')} onPress={() => void run(() => updateChurchAdmin(churchId, { youtubeChannelId: church.youtubeRequest!.channelId }), t('chDone'))} disabled={busy} /> : null}
            <Button small kind="soft" title={t('owSetChannel')} onPress={() => (channelId ? void run(() => updateChurchAdmin(churchId, { youtubeChannelId: channelId }), t('chDone')) : Alert.alert(church.name, t('owBadChannel')))} disabled={busy || !channel.trim()} />
            {church.youtubeChannelId ? <Button small kind="ghost" title={t('owRemoveChannel')} onPress={() => void run(() => updateChurchAdmin(churchId, { youtubeChannelId: null }), t('chDone'))} disabled={busy} /> : null}
          </>
        ) : <Button small kind="soft" title={t('chPropose')} onPress={() => void run(() => proposeChannel(churchId, channel), t('chChannelPending'))} disabled={busy || !channel.trim()} />}
        {church.youtubeChannelId ? <Button small kind="ghost" title={t('chRefreshVideos')} icon="sync" onPress={() => void run(() => refreshVideos(churchId), t('chDone'))} disabled={busy} /> : null}
      </View>

      <SectionTitle>{t('chReports')}</SectionTitle>
      {reports.length ? (
        <Group>
          {reports.map((d, i) => (
            <Row key={d.id} icon="flag" title={d.data.category} detail={[d.data.note, ago(d.data.createdAt, lang)].filter(Boolean).join(' · ')}
              onPress={() => actionSheet(d.data.category, [
                ...(d.data.target.startsWith('posts/') ? [{ text: t('chOpenItem'), onPress: () => router.push({ pathname: '/post/[id]', params: { id: d.data.target.split('/')[1] } }) }] : []),
                ...(d.data.target.startsWith('posts/') ? [{ text: t('chHide'), onPress: () => void run(() => moderate(d.data.target, 'hide')) }] : []),
                { text: t('chDismiss'), onPress: () => void run(() => resolveReport(d.id)) },
                { text: t('cancel'), style: 'cancel' },
              ])} last={i === reports.length - 1} />
          ))}
        </Group>
      ) : <Text style={[{ color: c.muted }, align]}>{t('chNoReports')}</Text>}
    </Page>
  );
}

/** The church admin is for its active pastor and the platform owner; teachers get a member-moderation-only view. */
async function fetchAdmin(churchId: string) {
  const [ch, me] = await Promise.all([getChurch(churchId), myMembership(churchId)]);
  const owner = isOwner();
  if (!ch || (!owner && (!me || !['pastor', 'teacher'].includes(me.role) || me.status !== 'active'))) throw new Error("Only this church's pastor or teacher can manage its members.");
  const teacherMode = !owner && me?.role === 'teacher';
  if (teacherMode) return { church: ch.data, people: await members(churchId), invites: [], reports: [], teacherMode };
  const [people, invites, reports] = await Promise.all([members(churchId), owner ? churchInvitations(churchId) : myInvitations(), churchReports(churchId).catch(() => [])]);
  return { church: ch.data, people, invites, reports, teacherMode: false };
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: 12, marginBottom: 6 },
  note: { borderRadius: 12, padding: 12, marginVertical: 8, textAlign: 'center' },
});
