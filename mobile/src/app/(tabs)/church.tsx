// "My Church" (Task1 §12): the reader's chosen church first; without one, a way to find it. Choosing a church is a
// preference only: reading the Bible and asking the Helper never need it.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ChurchView } from '@/components/church/ChurchView';
import { Button, Page } from '@/components/ui';
import { cloudConfigured } from '@/lib/config';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';
import { useTabBarSpace } from '@/lib/tabBar';

export default function MyChurchScreen() {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const churchId = useApp((s) => s.prefs.churchId);
  const tabSpace = useTabBarSpace(true);
  if (churchId && cloudConfigured()) return <ChurchView churchId={churchId} bottom={tabSpace} />;
  return (
    <Page bottom={tabSpace}>
      <View style={styles.box}>
        <Text style={[styles.title, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{t('chChoose')}</Text>
        <Text style={[styles.sub, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('chChooseIntro')}</Text>
        <Button title={t('chDiscoverChurches')} icon="search" onPress={() => router.push('/churches')} />
        <Button title={t('chOpenInvite')} icon="mail" kind="soft" onPress={() => router.push('/invite')} />
        <Button title={t('chRequest')} kind="ghost" onPress={() => router.push('/request-church')} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  box: { gap: 14, paddingTop: 24 },
  title: { fontSize: 26, fontWeight: '800' },
  sub: { fontSize: 16, lineHeight: 24 },
});
