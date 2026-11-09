import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui';
import { useT, useTheme } from '@/lib/hooks';

export default function NotFoundScreen() {
  const c = useTheme();
  const t = useT();
  return (
    <View style={[styles.wrap, { backgroundColor: c.bg }]}>
      <Text style={[styles.text, { color: c.text }]}>{t('notFound')}</Text>
      <Button title={t('goHome')} icon="book" onPress={() => router.replace('/')} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 24 },
  text: { fontSize: 18, textAlign: 'center' },
});
