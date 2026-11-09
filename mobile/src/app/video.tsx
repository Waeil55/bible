// A church video or livestream, played inside the app through YouTube's own embedded player (Task1 §13): YouTube
// delivers the video (no hosting cost for us), its ads and statistics stay YouTube's and the channel owner's, and
// nothing plays until the reader presses play. A channel's live page is used when the live state is not known.
import { Text } from '@/components/ScaledText';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { Button, wide } from '@/components/ui';
import { useLang, useT, useTheme } from '@/lib/hooks';

const ID = /^[A-Za-z0-9_-]{11}$/;
const CHANNEL = /^UC[A-Za-z0-9_-]{22}$/;

export default function VideoScreen() {
  const { id, channel, title } = useLocalSearchParams<{ id?: string; channel?: string; title?: string }>();
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const vid = id && ID.test(id) ? id : null;
  const ch = channel && CHANNEL.test(channel) ? channel : null;
  const embed = vid ? `https://www.youtube-nocookie.com/embed/${vid}?playsinline=1&rel=0` : ch ? `https://www.youtube-nocookie.com/embed/live_stream?channel=${ch}&playsinline=1` : null;
  const watch = vid ? `https://www.youtube.com/watch?v=${vid}` : ch ? `https://www.youtube.com/channel/${ch}/live` : null;
  // YouTube's player wants to know the page it is embedded in (a referrer), so it runs inside a tiny page of ours.
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%}</style></head><body><iframe src="${embed}" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></body></html>`;
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.pad, wide]}>
      <Stack.Screen options={{ title: title || t('chVideo') }} />
      {embed ? (
        <View style={styles.player}>
          {Platform.OS === 'web' ? (
            <iframe src={embed} style={{ border: 0, width: '100%', height: '100%' }} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          ) : (
            <WebView source={{ html, baseUrl: 'https://askholybible.com' }} allowsInlineMediaPlayback allowsFullscreenVideo mediaPlaybackRequiresUserAction style={{ backgroundColor: '#000' }} />
          )}
        </View>
      ) : (
        <Text style={{ color: c.text, textAlign: 'center' }}>{t('chNotOnYouTube')}</Text>
      )}
      {title ? <Text style={[styles.title, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{title}</Text> : null}
      <Text style={{ color: c.muted, fontSize: 13, lineHeight: 19, textAlign: rtl ? 'right' : 'left' }}>{t('chYoutubeNote')}</Text>
      {watch ? <Button title="YouTube" icon="video" kind="soft" onPress={() => void Linking.openURL(watch)} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 16, gap: 12, paddingBottom: 48 },
  player: { width: '100%', aspectRatio: 16 / 9, borderRadius: 14, overflow: 'hidden', backgroundColor: '#000' },
  title: { fontSize: 18, fontWeight: '800' },
});
