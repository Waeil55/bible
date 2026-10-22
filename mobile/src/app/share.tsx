// Share a verse as a picture (with the app's QR codes) to any app, to Facebook / X / Instagram / TikTok /
// WhatsApp / Telegram, or save it to Photos.
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { requestPermissionsAsync, saveToLibraryAsync } from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { Icon, type IconName } from '@/components/Icon';
import { CARD_H, CARD_STYLES, CARD_W, ShareCard } from '@/components/ShareCard';
import { ErrorView, Loading, SectionTitle, Segmented, wide } from '@/components/ui';
import { bookById, loadChapter } from '@/engine';
import { CONFIG } from '@/lib/config';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { setPrefs, useApp } from '@/lib/store';
import type { Lang } from '@/lib/types';

type Target = 'sheet' | 'photos' | 'facebook' | 'x' | 'instagram' | 'tiktok' | 'whatsapp' | 'telegram' | 'copy';

const BRAND: Record<Target, { label: string; color: string; icon?: IconName; glyph?: string }> = {
  sheet: { label: '', color: '#7a2e12', icon: 'share' },
  photos: { label: '', color: '#2f7d4a', icon: 'download' },
  facebook: { label: 'Facebook', color: '#1877F2', glyph: 'f' },
  x: { label: 'X', color: '#000000', glyph: '𝕏' },
  instagram: { label: 'Instagram', color: '#C13584', glyph: '◎' },
  tiktok: { label: 'TikTok', color: '#111111', glyph: '♪' },
  whatsapp: { label: 'WhatsApp', color: '#25D366', glyph: '✆' },
  telegram: { label: 'Telegram', color: '#229ED9', glyph: '➤' },
  copy: { label: '', color: '#6b5a45', icon: 'copy' },
};

export default function ShareScreen() {
  const p = useLocalSearchParams<{ book: string; chapter: string; verse: string }>();
  const book = String(p.book);
  const chapter = Number(p.chapter);
  const verse = Number(p.verse);
  const c = useTheme();
  const t = useT();
  const uiLang = useLang();
  const readLang = useApp((s) => s.prefs.readLang);
  const styleIndex = useApp((s) => s.prefs.cardStyle);
  const [cardLang, setCardLang] = useState<Lang>(readLang);
  const [busy, setBusy] = useState<Target | null>(null);
  const [message, setMessage] = useState('');
  const card = useRef<View>(null);
  const { width } = useWindowDimensions();
  const { data, error, loading, reload } = useAsync(() => loadChapter(book, chapter), [book, chapter]);

  const bk = bookById(book);
  const v = data?.verses[verse - 1];
  const text = v ? (cardLang === 'ar' ? v.ar : v.en) : '';
  const reference = `${bk ? bk[cardLang] : book} ${chapter}:${verse}`;
  const caption = `${text} (${reference})\n\n${t('downloadApp')}\niOS: ${CONFIG.iosUrl}\nAndroid: ${CONFIG.androidUrl}`;
  const scale = Math.min(1, (width - 32) / CARD_W);

  /** The card as a PNG file (1080 × 1350). */
  const capture = async (): Promise<string> =>
    captureRef(card, { format: 'png', quality: 1, result: 'tmpfile', width: 1080, height: 1350 });

  const shareImage = async (title: string) => {
    if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) {
      await Clipboard.setStringAsync(caption);
      setMessage(t('copied'));
      return;
    }
    const uri = await capture();
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: title });
  };

  const open = async (url: string, fallback?: string) => {
    try {
      if (await Linking.canOpenURL(url)) return void (await Linking.openURL(url));
    } catch {
      /* not installed */
    }
    if (fallback) await Linking.openURL(fallback);
  };

  const run = async (target: Target) => {
    if (busy || !text) return;
    setBusy(target);
    setMessage('');
    try {
      void Haptics.selectionAsync().catch(() => undefined);
      const enc = encodeURIComponent;
      switch (target) {
        case 'sheet':
          await shareImage(t('shareVerse'));
          break;
        case 'photos': {
          if (Platform.OS === 'web') throw new Error(t('photoPermission'));
          const perm = await requestPermissionsAsync(true, ['photo']);
          if (!perm.granted) {
            Alert.alert(t('saveToPhotos'), t('photoPermission'), [{ text: t('cancel'), style: 'cancel' }, { text: t('settings'), onPress: () => void Linking.openSettings() }]);
            break;
          }
          await saveToLibraryAsync(await capture());
          setMessage(t('savedToPhotos'));
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
          break;
        }
        case 'facebook':
          await open(`https://www.facebook.com/sharer/sharer.php?u=${enc(CONFIG.siteUrl)}&quote=${enc(`${text} (${reference})`)}`);
          break;
        case 'x':
          await open(`https://x.com/intent/post?text=${enc(`“${text}” (${reference})`)}&url=${enc(CONFIG.siteUrl)}`);
          break;
        case 'whatsapp':
          await open(`whatsapp://send?text=${enc(caption)}`, `https://wa.me/?text=${enc(caption)}`);
          break;
        case 'telegram':
          await open(`tg://msg?text=${enc(caption)}`, `https://t.me/share/url?url=${enc(CONFIG.siteUrl)}&text=${enc(`${text} (${reference})`)}`);
          break;
        case 'instagram':
        case 'tiktok':
          // both take a picture only through the system share sheet (their own posting needs their SDKs)
          setMessage(t('instagramHint'));
          await Clipboard.setStringAsync(caption);
          await shareImage(BRAND[target].label);
          break;
        case 'copy':
          await Clipboard.setStringAsync(caption);
          setMessage(t('copied'));
          break;
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const targets: Target[] = ['sheet', 'photos', 'facebook', 'x', 'instagram', 'tiktok', 'whatsapp', 'telegram', 'copy'];
  const label = (k: Target) => (k === 'sheet' ? t('moreApps') : k === 'photos' ? t('saveToPhotos') : k === 'copy' ? t('copy') : BRAND[k].label);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorView error={error} onRetry={reload} />;

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.pad, wide]}>
      <View style={[styles.previewWrap, { height: CARD_H * scale }]}>
        <View style={{ transform: [{ scale }], width: CARD_W, height: CARD_H }}>
          <View style={styles.shadow}>
            <ShareCard ref={card} text={text} reference={reference} lang={cardLang} styleIndex={styleIndex} />
          </View>
        </View>
      </View>

      <View style={styles.row}>
        <View style={styles.flex}>
          <Segmented value={cardLang} onChange={setCardLang} options={[{ value: 'ar' as Lang, label: 'العربية' }, { value: 'en' as Lang, label: 'English' }]} />
        </View>
      </View>

      <SectionTitle>{t('cardStyle')}</SectionTitle>
      <View style={[styles.styles, uiLang === 'ar' && styles.rev]}>
        {CARD_STYLES.map((s, i) => (
          <Pressable key={s.name} onPress={() => setPrefs({ cardStyle: i })} accessibilityLabel={s.name} style={[styles.swatch, { backgroundColor: s.colors[0], borderColor: i === styleIndex ? c.tint : c.border, borderWidth: i === styleIndex ? 3 : 1 }]}>
            <View style={[styles.swatchInner, { backgroundColor: s.colors[1] }]} />
          </Pressable>
        ))}
      </View>

      <SectionTitle>{t('shareTo')}</SectionTitle>
      <View style={[styles.grid, uiLang === 'ar' && styles.rev]}>
        {targets.map((k) => (
          <Pressable key={k} onPress={() => void run(k)} style={({ pressed }) => [styles.target, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.7 : 1 }]} accessibilityRole="button" accessibilityLabel={label(k)}>
            <View style={[styles.badge, { backgroundColor: BRAND[k].color }]}>
              {busy === k ? <ActivityIndicator color="#fff" /> : BRAND[k].icon ? <Icon name={BRAND[k].icon as IconName} color="#fff" size={22} /> : <Text style={styles.glyph}>{BRAND[k].glyph}</Text>}
            </View>
            <Text numberOfLines={1} style={[styles.targetLabel, { color: c.text }]}>{label(k)}</Text>
          </Pressable>
        ))}
      </View>
      {message ? <Text style={[styles.message, { color: c.muted }]}>{message}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 16, paddingBottom: 48 },
  flex: { flex: 1 },
  previewWrap: { alignItems: 'center', justifyContent: 'flex-start', marginBottom: 16 },
  shadow: { borderRadius: 18, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  row: { flexDirection: 'row' },
  styles: { flexDirection: 'row', gap: 14 },
  rev: { flexDirection: 'row-reverse' },
  swatch: { width: 52, height: 52, borderRadius: 26, overflow: 'hidden', alignItems: 'flex-end', justifyContent: 'flex-end' },
  swatchInner: { width: 26, height: 26, borderTopLeftRadius: 26 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  target: { width: '30.5%', alignItems: 'center', paddingVertical: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, gap: 8 },
  badge: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  glyph: { color: '#fff', fontSize: 22, fontWeight: '800' },
  targetLabel: { fontSize: 13, fontWeight: '600' },
  message: { textAlign: 'center', marginTop: 14, fontSize: 14 },
});
