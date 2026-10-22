// The Bible Helper's saved conversations (on this device only): open one again, or delete it.
import { router } from 'expo-router';
import { Alert, FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, Empty, wide } from '@/components/ui';
import { deleteAllChats, deleteChat, useChats } from '@/lib/chats';
import { useLang, useT, useTheme } from '@/lib/hooks';

export default function ChatsScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const chats = useChats();
  const when = (ms: number) => new Date(ms).toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const confirmAll = () => {
    if (Platform.OS === 'web') return deleteAllChats();
    Alert.alert(t('deleteAllChats'), '', [{ text: t('cancel'), style: 'cancel' }, { text: t('delete'), style: 'destructive', onPress: deleteAllChats }]);
  };

  return (
    <FlatList
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.pad, wide]}
      data={chats}
      keyExtractor={(x) => x.id}
      ListHeaderComponent={<Text style={[styles.note, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('chatsNote')}</Text>}
      ListEmptyComponent={<Empty text={t('noChats')} />}
      ListFooterComponent={chats.length ? <View style={styles.foot}><Button title={t('deleteAllChats')} kind="ghost" icon="trash" small onPress={confirmAll} /></View> : null}
      renderItem={({ item }) => (
        <View style={[styles.row, { backgroundColor: c.card, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Pressable
            style={styles.flex}
            accessibilityRole="button"
            onPress={() => router.navigate({ pathname: '/ask', params: { chat: item.id } })}>
            <Text numberOfLines={2} style={[styles.title, { color: c.text, textAlign: /[؀-ۿ]/.test(item.title) ? 'right' : 'left' }]}>{item.title}</Text>
            <Text style={[styles.meta, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{`${when(item.t)} · ${item.msgs.length}`}</Text>
          </Pressable>
          <Pressable onPress={() => deleteChat(item.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('delete')}>
            <Icon name="trash" size={18} color={c.muted} />
          </Pressable>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: 16, paddingBottom: 40, gap: 8 },
  note: { fontSize: 13, marginBottom: 6 },
  row: { alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 16, fontWeight: '600', lineHeight: 22 },
  meta: { fontSize: 12, marginTop: 4 },
  foot: { alignItems: 'center', marginTop: 12 },
});
