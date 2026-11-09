// One Agpeya hour, with a contents menu that jumps to each prayer, and Listen: the hour's recording (or, with none,
// the hour read aloud) in the app's one player.
import { Text } from '@/components/ScaledText';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Html } from '@/components/Html';
import { Icon } from '@/components/Icon';
import { ReadingSurface, useLook } from '@/components/Reading';
import { CloseButton, ErrorView, Loading, wide } from '@/components/ui';
import { enc, getJSON } from '@/lib/api';
import { useAppTheme, useAsync, useT } from '@/lib/hooks';
import { MARGINS } from '@/lib/look';
import { plainText, usePage } from '@/lib/page';
import { getPlayer, playAgpeya, toggle, usePlayer } from '@/lib/player';
import { readAloud } from '@/lib/readAloud';
import { useApp } from '@/lib/store';
import type { AgpeyaHour } from '@/lib/types';

export default function AgpeyaHourScreen() {
  const { hour } = useLocalSearchParams<{ hour: string }>();
  // the hour is a reading page: the reading look's colours, paper, font and margins (the header keeps the theme's)
  const look = useLook();
  const c = look.c;
  const app = useAppTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const readLang = useApp((s) => s.prefs.readLang);
  const uiLang = useApp((s) => s.prefs.uiLang);
  const { data, error, loading, reload } = useAsync(() => getJSON<AgpeyaHour>(`agpeya/${readLang}/${enc(String(hour))}.json`), [readLang, hour]);
  const scroll = useRef<ScrollView>(null);
  const positions = useRef<number[]>([]);
  const [menu, setMenu] = useState(false);
  const keepAwake = useApp((s) => s.prefs.keepAwake);
  const pageInfo = useMemo(() => (data ? { title: `${t('agpeya')} · ${data.title}`, text: plainText(data.html) } : null), [data, t]);
  usePage(pageInfo);
  // listening: the hour's recording in the one player (lib/player.ts); an hour with no recording is read aloud
  const here = usePlayer((s) => {
    const q = s.queue[s.index];
    return !!s.album && ((q?.kind === 'agpeya' && q.ref?.hour === hour && q.ref.lang === readLang) || q?.sayId === `agpeya:${readLang}:${hour}`);
  });
  const on = usePlayer((s) => s.want) && here;
  const listen = async () => {
    if (here) return toggle();
    if (!data) return;
    await playAgpeya(readLang, uiLang, [{ id: String(hour), title: data.title }], 0);
    if (getPlayer().error === 'none') readAloud(`agpeya:${readLang}:${hour}`, plainText(data.html), readLang, data.title);
  };
  useFocusEffect(
    useCallback(() => {
      if (!keepAwake) return undefined;
      void activateKeepAwakeAsync('agpeya').catch(() => undefined);
      return () => void deactivateKeepAwake('agpeya').catch(() => undefined);
    }, [keepAwake]),
  );

  return (
    <ReadingSurface look={look} screen>
      <Stack.Screen
        options={{
          title: data?.title || t('agpeya'),
          headerRight: () => (
            <View style={styles.head}>
              <Pressable onPress={() => void listen()} hitSlop={10} accessibilityRole="button" accessibilityLabel={on ? t('pause') : t('plListenHour')}>
                <Icon name={on ? 'pause' : 'volume'} color={app.tint} />
              </Pressable>
              <Pressable onPress={() => setMenu(true)} hitSlop={10} accessibilityLabel={t('contents')}>
                <Icon name="more" color={app.tint} />
              </Pressable>
            </View>
          ),
        }}
      />
      {loading && !data ? <Loading /> : error ? <ErrorView error={error} onRetry={reload} /> : data ? (
        <ScrollView ref={scroll} contentContainerStyle={[styles.pad, wide, { paddingHorizontal: MARGINS[look.margin].page }]}>
          <Html html={data.html} size={18} onHeading={(n, y) => { positions.current[n] = y; }} />
        </ScrollView>
      ) : null}

      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={styles.shade} onPress={() => setMenu(false)} />
        <View style={[styles.menu, { backgroundColor: c.card, paddingBottom: insets.bottom + 10 }]}>
          <CloseButton onPress={() => setMenu(false)} style={styles.x} />
          <Text style={[styles.menuTitle, { color: c.text }]}>{t('contents')}</Text>
          <ScrollView>
            {(data?.sections || []).map((s, i) => (
              <Pressable
                key={i}
                onPress={() => {
                  setMenu(false);
                  const y = positions.current[i];
                  if (y != null) scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
                }}
                style={({ pressed }) => [styles.menuRow, { borderBottomColor: c.border, opacity: pressed ? 0.6 : 1 }]}>
                <Text style={{ color: c.text, fontSize: 16, textAlign: readLang === 'ar' ? 'right' : 'left' }}>{typeof s === 'string' ? s : s.title}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </ReadingSurface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  pad: { padding: 18, paddingBottom: 60 },
  shade: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  menu: { maxHeight: '70%', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 18, paddingTop: 14 },
  menuTitle: { fontSize: 18, fontWeight: '800', marginBottom: 8, textAlign: 'center' },
  x: { position: 'absolute', top: 14, right: 14, zIndex: 1 },
  menuRow: { paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
});
