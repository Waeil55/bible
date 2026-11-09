// The reader's profile: account, activity, recent chapters and readings, saved verses, plan, preferences.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { THEME_LABEL } from '@/components/LookParts';
import { Button, Field, Group, Page, Row, SectionTitle } from '@/components/ui';
import { authorName, bookById } from '@/engine';
import { deleteAccount, emailVerified, sendVerification } from '@/lib/auth';
import { cloudConfigured } from '@/lib/config';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { themeChoice } from '@/lib/look';
import { focusPassage, setProfile, setState, signOut, syncDown, unblock, useApp } from '@/lib/store';

export default function ProfileScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const profile = useApp((s) => s.profile);
  const session = useApp((s) => s.session);
  const syncedAt = useApp((s) => s.syncedAt);
  const prefs = useApp((s) => s.prefs);
  const history = useApp((s) => s.history);
  const marks = useApp((s) => s.marks);
  const plan = useApp((s) => s.plan);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile.name);
  const [syncing, setSyncing] = useState(false);
  const [verified, setVerified] = useState<boolean | null>(null);
  const rtl = lang === 'ar';

  // Whether the account's email is confirmed: until it is, the reader can ask for the email again.
  useEffect(() => {
    let live = true;
    if (session) void emailVerified(session).then((v) => live && setVerified(v));
    return () => {
      live = false;
    };
  }, [session]);
  const resend = async () => {
    if (!session) return;
    try {
      await sendVerification(session);
      Alert.alert(t('resendVerify'), t('verifySent'));
    } catch (e) {
      Alert.alert(t('resendVerify'), e instanceof Error ? e.message : String(e));
    }
  };

  const stats = [
    { n: Object.keys(history.read).length, label: t('chaptersRead') },
    { n: Object.keys(marks).length, label: t('versesSaved') },
    { n: history.readings.length, label: t('readingsOpened') },
  ];
  const locale = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
  const joined = new Date(profile.joined).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  const theme = t(THEME_LABEL[themeChoice(prefs)]);

  // deleting the account from the app (App Store rule 5.1.1(v)); what is saved on this phone stays
  const removeAccount = () => {
    if (!session) return;
    Alert.alert(t('deleteAccount'), t('deleteAccountQ'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAccount(session);
            setState({ session: null, syncedAt: null });
            Alert.alert(t('deleteAccount'), t('accountDeleted'));
          } catch (e) {
            Alert.alert(t('deleteAccount'), e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);
  };

  return (
    <Page>
      <View style={styles.head}>
        <Avatar name={profile.name || session?.name || ''} size={84} />
        {editing ? (
          <View style={styles.edit}>
            <Field value={name} onChangeText={setName} placeholder={t('name')} autoFocus />
            <Button title={t('save')} small onPress={() => { setProfile({ name: name.trim() }); setEditing(false); }} />
          </View>
        ) : (
          <>
            <Text style={[styles.name, { color: c.text }]}>{profile.name || session?.name || t('guest')}</Text>
            <Text style={{ color: c.muted }}>{session ? session.email : t('joined', { d: joined })}</Text>
            <Button title={t('editProfile')} small kind="soft" onPress={() => { setName(profile.name); setEditing(true); }} />
          </>
        )}
      </View>

      <View style={[styles.stats, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        {stats.map((s) => (
          <View key={s.label} style={[styles.stat, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={[styles.statN, { color: c.tint }]}>{s.n}</Text>
            <Text style={[styles.statL, { color: c.muted }]}>{s.label}</Text>
          </View>
        ))}
      </View>

      <SectionTitle>{t('profile')}</SectionTitle>
      <Group>
        {session ? (
          <>
            <Row icon="sync" title={syncing ? t('loading') : t('syncNow')} detail={syncedAt ? `${t('synced')} · ${new Date(syncedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}` : t('cloudProfile')} onPress={async () => { setSyncing(true); await syncDown(); setSyncing(false); }} />
            {verified === false ? <Row icon="send" title={t('resendVerify')} detail={t('notVerified')} onPress={() => void resend()} /> : null}
            <Row icon="logout" title={t('signOut')} onPress={() => void signOut()} />
            <Row icon="trash" title={t('deleteAccount')} danger onPress={removeAccount} last />
          </>
        ) : cloudConfigured() ? (
          <Row icon="person" title={t('signIn')} detail={t('localProfile')} onPress={() => router.push('/login')} last />
        ) : (
          <Row icon="person" title={t('editProfile')} detail={t('cloudOff')} onPress={() => { setName(profile.name); setEditing(true); }} last />
        )}
      </Group>

      {Object.keys(prefs.blocked).length ? (
        <>
          <SectionTitle>{t('chBlockedPeople')}</SectionTitle>
          <Group>
            {Object.entries(prefs.blocked).map(([uid, who], i, a) => (
              <Row key={uid} icon="person" title={who || t('guest')} detail={t('chUnblock')} last={i === a.length - 1}
                onPress={() => Alert.alert(t('chUnblock'), t('chUnblockQ', { name: who || t('guest') }), [
                  { text: t('cancel'), style: 'cancel' },
                  { text: t('chUnblock'), onPress: () => unblock(uid) },
                ])} />
            ))}
          </Group>
        </>
      ) : null}

      <SectionTitle>{t('recentChapters')}</SectionTitle>
      <Group>
        {history.chapters.length ? history.chapters.slice(0, 8).map((h, i, a) => {
          const bk = bookById(h.book);
          return (
            <Row key={`${h.book}${h.chapter}`} icon="history" title={`${bk ? bk[lang] : h.book} ${h.chapter}`} detail={new Date(h.t).toLocaleDateString(locale, { day: 'numeric', month: 'short' })} last={i === a.length - 1} onPress={() => { focusPassage(h.book, h.chapter); router.navigate('/bible'); }} />
          );
        }) : <Row title="—" last />}
      </Group>

      <SectionTitle>{t('recentReadings')}</SectionTitle>
      <Group>
        {history.readings.length ? history.readings.slice(0, 6).map((r, i, a) => (
          <Row key={r.date} icon="readings" title={new Date(r.date + 'T12:00:00').toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })} last={i === a.length - 1} onPress={() => router.navigate('/readings')} />
        )) : <Row title="—" last />}
      </Group>

      <SectionTitle>{t('saved')}</SectionTitle>
      <Group>
        <Row icon="saved" title={t('saved')} detail={String(Object.keys(marks).length)} onPress={() => router.push('/saved')} />
        <Row icon="plan" title={t('plan')} detail={plan.id ? `${Object.keys(plan.read).length} ✓` : '—'} onPress={() => router.push('/plan')} last />
      </Group>

      <SectionTitle>{t('preferences')}</SectionTitle>
      <Group>
        <Row icon="globe" title={t('appLanguage')} detail={prefs.uiLang === 'ar' ? 'العربية' : 'English'} onPress={() => router.push('/settings')} />
        <Row icon="book" title={t('readLanguage')} detail={prefs.readLang === 'ar' ? 'العربية' : 'English'} onPress={() => router.push('/settings')} />
        <Row icon="moon" title={t('theme')} detail={theme} onPress={() => router.push('/reading')} />
        <Row icon="textSize" title={t('textSize')} detail={`${Math.round(prefs.fontScale * 100)}%`} onPress={() => router.push('/settings')} />
        <Row icon="sparkles" title={t('preferredPastor')} detail={authorName(prefs.author, lang)} onPress={() => router.push('/settings')} last />
      </Group>
    </Page>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: 8, marginBottom: 10 },
  edit: { width: '100%', gap: 10, alignItems: 'center' },
  name: { fontSize: 24, fontWeight: '800' },
  stats: { gap: 10, marginTop: 8 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  statN: { fontSize: 24, fontWeight: '800' },
  statL: { fontSize: 12, textAlign: 'center', marginTop: 2 },
});
