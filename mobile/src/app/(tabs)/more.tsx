// "More": the profile, then every other page.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { Group, Page, Row, SectionTitle } from '@/components/ui';
import { bookById } from '@/engine';
import { askHelper } from '@/lib/askHelper';
import { useChats } from '@/lib/chats';
import { isOwner } from '@/lib/church';
import { cloudConfigured } from '@/lib/config';
import { t as translate } from '@/lib/i18n';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';
import { useTabBarSpace } from '@/lib/tabBar';

export default function MoreScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const profile = useApp((s) => s.profile);
  const session = useApp((s) => s.session);
  const marks = useApp((s) => s.marks);
  const read = useApp((s) => s.history.read);
  const name = profile.name || session?.name || t('guest');
  const saved = Object.keys(marks).length;
  const chats = useChats();
  const readCount = Object.keys(read).length;
  // the chapter read last: the quiz and the summary are about it
  const last = useApp((s) => s.history.last);
  const lastName = `${bookById(last.book)?.[lang] || last.book} ${last.chapter}`;
  const readLang = useApp((s) => s.prefs.readLang);
  const tabSpace = useTabBarSpace(true);

  return (
    <Page bottom={tabSpace}>
      <Pressable onPress={() => router.push('/profile')} style={({ pressed }) => [styles.card, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.85 : 1, flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
        <Avatar name={profile.name || session?.name || ''} />
        <View style={[styles.flex, { alignItems: lang === 'ar' ? 'flex-end' : 'flex-start' }]}>
          <Text style={[styles.name, { color: c.text }]}>{name}</Text>
          <Text style={{ color: c.muted, fontSize: 13 }}>{session ? session.email : t('localProfile')}</Text>
          <Text style={{ color: c.tint, fontSize: 13, marginTop: 4, fontWeight: '600' }}>
            {readCount} {t('chaptersRead')} · {saved} {t('versesSaved')}
          </Text>
        </View>
        <Icon name={lang === 'ar' ? 'left' : 'right'} color={c.muted} size={16} />
      </Pressable>

      <SectionTitle>{t('bible')}</SectionTitle>
      <Group>
        <Row icon="search" title={t('search')} onPress={() => router.push('/search')} />
        <Row icon="saved" title={t('saved')} detail={saved ? String(saved) : undefined} onPress={() => router.push('/saved')} />
        <Row icon="plan" title={t('plan')} onPress={() => router.push('/plan')} />
        <Row icon="history" title={t('chats')} detail={chats.length ? String(chats.length) : undefined} onPress={() => router.push('/chats')} last />
      </Group>

      {cloudConfigured() ? (
        <>
          <SectionTitle>{t('chMy')}</SectionTitle>
          <Group>
            <Row icon="church" title={t('chMy')} onPress={() => router.navigate('/church')} />
            <Row icon="search" title={t('chDiscoverChurches')} onPress={() => router.push('/churches')} />
            <Row icon="bell" title={t('chNotifications')} onPress={() => router.push('/notifications')} />
            <Row icon="bookmark" title={t('chSavedPosts')} onPress={() => router.push('/saved-posts')} />
            <Row icon="mail" title={t('chOpenInvite')} onPress={() => router.push('/invite')} />
            <Row icon="plus" title={t('chRequest')} onPress={() => router.push('/request-church')} last={!session} />
            {session ? <Row icon="shield" title={t('chOwner')} detail={isOwner() ? undefined : t('chBecomeOwner')} onPress={() => router.push('/owner')} last /> : null}
          </Group>
        </>
      ) : null}
      <SectionTitle>{t('aiTools')}</SectionTitle>
      <Group>
        <Row icon="sparkles" title={t('helperTitle')} detail={t('toolsHint')} onPress={() => router.navigate('/ask')} />
        <Row icon="search" title={t('byMeaning')} detail={t('meaningHint')} onPress={() => router.push({ pathname: '/search', params: { mode: 'meaning' } })} />
        <Row icon="quiz" title={t('quizChapter')} detail={lastName} onPress={() => router.push({ pathname: '/quiz', params: { book: last.book, chapter: String(last.chapter) } })} />
        <Row icon="idea" title={t('summarizeChapter')} detail={lastName} onPress={() => askHelper(translate(readLang, 'summaryQ', { b: bookById(last.book)?.[readLang] || last.book, c: last.chapter }), { book: last.book, chapter: last.chapter })} />
        <Row icon="memorize" title={t('memorize')} detail={t('memorizeHint')} onPress={() => router.push('/memorize')} last />
      </Group>

      <SectionTitle>{t('readings')}</SectionTitle>
      <Group>
        <Row icon="readings" title={t('katameros')} onPress={() => router.push('/readings')} />
        <Row icon="saint" title={t('synaxarium')} onPress={() => router.push({ pathname: '/readings', params: { tab: 'syn' } })} />
        <Row icon="agpeya" title={t('agpeya')} onPress={() => router.push('/agpeya')} />
        <Row icon="listen" title={t('media')} onPress={() => router.push('/listen')} />
        <Row icon="download" title={t('offline')} onPress={() => router.push('/offline')} last />
      </Group>

      <SectionTitle>{t('library')}</SectionTitle>
      <Group>
        <Row icon="library" title={t('library')} onPress={() => router.push('/library')} />
        <Row icon="dictionary" title={t('dictionary')} onPress={() => router.push('/dictionary')} last />
      </Group>

      <SectionTitle>{t('settings')}</SectionTitle>
      <Group>
        <Row icon="settings" title={t('settings')} onPress={() => router.push('/settings')} />
        {session || !cloudConfigured() ? null : <Row icon="person" title={t('signIn')} onPress={() => router.push('/login')} />}
        <Row icon="info" title={t('about')} onPress={() => router.push('/about')} />
        <Row icon="lock" title={t('privacy')} onPress={() => router.push('/privacy')} last />
      </Group>
    </Page>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 20, fontWeight: '800' },
});
