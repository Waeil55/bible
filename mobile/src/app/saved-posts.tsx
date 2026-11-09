// Posts the reader saved (Task1 §17). Each is read again through its own rules, so saving never gives access: a post
// that was hidden, deleted or made private shows as unavailable.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { PostCard, useToken } from '@/components/church/bits';
import { Button, Empty, ErrorView, Loading, wide } from '@/components/ui';
import { save, savedPosts } from '@/lib/church';
import { useAsync, useT, useTheme } from '@/lib/hooks';
import { useApp } from '@/lib/store';

export default function SavedPostsScreen() {
  const c = useTheme();
  const t = useT();
  const token = useToken();
  const session = useApp((s) => s.session);
  const { data, error, loading, reload } = useAsync(() => savedPosts(), [session?.userId]);
  if (!session) return <View style={{ flex: 1, backgroundColor: c.bg }}><Empty text={t('chSignInFirst')} /><Button title={t('signIn')} onPress={() => router.push('/login')} /></View>;
  if (error) return <ErrorView error={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;
  if (!data?.length) return <View style={{ flex: 1, backgroundColor: c.bg }}><Empty text={t('chNoSaved')} /></View>;
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.pad, wide]}>
      {data.map(({ id, post }) =>
        post ? <PostCard key={id} id={id} post={post} token={token} showChurch /> : (
          <View key={id} style={[styles.gone, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={{ color: c.muted, flex: 1 }}>{t('chUnavailable')}</Text>
            <Button small kind="ghost" title={t('delete')} onPress={() => void save(id, '', false).then(reload)} />
          </View>
        ),
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 16, paddingBottom: 48 },
  gone: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, marginBottom: 12 },
});
