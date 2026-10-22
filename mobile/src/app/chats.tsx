// The Bible Helper's saved conversations (on this device only): start a new one, find one, open it again, pin it on
// top, share it, or delete it. Opened from the Ask tab or from the helper over a page (?from=ask|helper): choosing a
// conversation goes back there with it open.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, FlatList, Platform, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, Empty, wide } from '@/components/ui';
import { chatText, deleteAllChats, deleteChat, searchChats, setPinned, useChats, type Chat } from '@/lib/chats';
import { newChat, openChat } from '@/lib/chatSession';
import { useLang, useT, useTheme } from '@/lib/hooks';

export default function ChatsScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const row = rtl ? 'row-reverse' : 'row';
  const { from } = useLocalSearchParams<{ from?: string }>();
  const chats = useChats();
  const [query, setQuery] = useState('');
  const shown = searchChats(chats, query);
  const when = (ms: number) => new Date(ms).toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  // back to the helper this list was opened from, or to the Ask tab
  const goToChat = () => {
    if ((from === 'helper' || from === 'ask') && router.canGoBack()) router.back();
    else router.navigate('/ask');
  };
  const confirmAll = () => {
    if (Platform.OS === 'web') return deleteAllChats();
    Alert.alert(t('deleteAllChats'), '', [{ text: t('cancel'), style: 'cancel' }, { text: t('delete'), style: 'destructive', onPress: deleteAllChats }]);
  };
  const share = (x: Chat) => void Share.share({ message: chatText(x, { you: t('you'), helper: t('helperTitle') }) }).catch(() => undefined);

  return (
    <FlatList
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.pad, wide]}
      data={shown}
      keyExtractor={(x) => x.id}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={styles.headGap}>
          <Pressable
            onPress={() => {
              newChat();
              goToChat();
            }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.newBtn, { backgroundColor: c.tint, flexDirection: row, opacity: pressed ? 0.8 : 1 }]}>
            <Icon name="plus" color={c.dark ? '#18130e' : '#fff'} size={20} />
            <Text style={{ color: c.dark ? '#18130e' : '#fff', fontSize: 16, fontWeight: '800' }}>{t('newChat')}</Text>
          </Pressable>
          {chats.length ? (
            <View style={[styles.search, { backgroundColor: c.card, borderColor: c.border, flexDirection: row }]}>
              <Icon name="search" color={c.muted} size={18} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('searchChats')}
                placeholderTextColor={c.muted}
                returnKeyType="search"
                style={[styles.searchInput, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}
              />
              {query ? (
                <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('close')}>
                  <Icon name="close" color={c.muted} size={16} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
          <Text style={[styles.note, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('chatsNote')}</Text>
        </View>
      }
      ListEmptyComponent={<Empty text={chats.length ? t('noChatFound') : t('noChats')} />}
      ListFooterComponent={chats.length ? <View style={styles.foot}><Button title={t('deleteAllChats')} kind="ghost" icon="trash" small onPress={confirmAll} /></View> : null}
      renderItem={({ item }) => (
        <View style={[styles.row, { backgroundColor: c.card, borderColor: c.border, flexDirection: row }]}>
          <Pressable
            style={styles.flex}
            accessibilityRole="button"
            onPress={() => {
              openChat(item.id);
              goToChat();
            }}>
            <View style={[styles.titleRow, { flexDirection: row }]}>
              {item.pinned ? <Icon name="pin" size={14} color={c.tint} /> : null}
              <Text numberOfLines={2} style={[styles.title, { color: c.text, textAlign: /[؀-ۿ]/.test(item.title) ? 'right' : 'left' }]}>{item.title}</Text>
            </View>
            <Text style={[styles.meta, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{`${when(item.t)} · ${item.msgs.length}`}</Text>
          </Pressable>
          <View style={[styles.btns, { flexDirection: row }]}>
            <Pressable onPress={() => setPinned(item.id, !item.pinned)} hitSlop={8} accessibilityRole="button" accessibilityLabel={item.pinned ? t('unpin') : t('pin')}>
              <Icon name="pin" size={18} color={item.pinned ? c.tint : c.muted} />
            </Pressable>
            <Pressable onPress={() => share(item)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('shareChat')}>
              <Icon name="share" size={18} color={c.muted} />
            </Pressable>
            <Pressable onPress={() => deleteChat(item.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('delete')}>
              <Icon name="trash" size={18} color={c.muted} />
            </Pressable>
          </View>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: 16, paddingBottom: 40, gap: 8 },
  headGap: { gap: 10, marginBottom: 4 },
  newBtn: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: 16 },
  search: { alignItems: 'center', gap: 8, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 10 },
  note: { fontSize: 13 },
  row: { alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  titleRow: { alignItems: 'center', gap: 6 },
  title: { flex: 1, fontSize: 16, fontWeight: '600', lineHeight: 22 },
  meta: { fontSize: 12, marginTop: 4 },
  btns: { alignItems: 'center', gap: 16 },
  foot: { alignItems: 'center', marginTop: 12 },
});
