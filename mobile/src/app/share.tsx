// Share a verse as a picture (with the app's QR codes) to any app, to Facebook / X / Instagram / TikTok /
// WhatsApp / Telegram, or save it to Photos.
import { Text } from '@/components/ScaledText';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { requestPermissionsAsync, saveToLibraryAsync } from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import AgapeShare from '../../modules/agape-share';

import { Icon, type IconName } from '@/components/Icon';
import { SCENES } from '@/components/ScenePicture';
import { CARD_H, CARD_STYLES, CARD_W, ShareCard } from '@/components/ShareCard';
import { ErrorView, Loading, SectionTitle, Segmented, wide } from '@/components/ui';
import { bookById, loadChapter, makePicture, picturesAvailable } from '@/engine';
import { CONFIG } from '@/lib/config';
import { aiAllowed } from '@/lib/consent';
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
  const p = useLocalSearchParams<{ book: string; chapter: string; verse: string; to?: string }>();
  const book = String(p.book);
  const chapter = Number(p.chapter);
  // the verses in the picture: from one verse up to MAX_VERSES in a row
  const [range, setRange] = useState(() => {
    const from = Math.max(1, Number(p.verse) || 1);
    return { from, to: Math.max(from, Math.min(from + MAX_VERSES - 1, Number(p.to) || from)) };
  });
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
  // a picture behind the verses: a Christian scene drawn here, or an AI picture when the helper server can paint one
  const pictures = useAsync(() => picturesAvailable(), []);
  const [photo, setPhoto] = useState<string | null>(null);
  const [scene, setScene] = useState<number | null>(null);
  const [painting, setPainting] = useState(false);
  // seconds the AI picture still waits for its turn (the free painter has a queue; -1: waiting for a free painter)
  const [wait, setWait] = useState(0);
  const stopPaint = useRef<AbortController | null>(null);
  useEffect(() => () => stopPaint.current?.abort(), []);
  // another scene than the one shown, at random
  const newScene = () => {
    setPhoto(null);
    setScene((n) => (n == null ? Math.floor(Math.random() * 1000) : n + 1 + Math.floor(Math.random() * (SCENES - 1))));
  };

  const bk = bookById(book);
  const count = data?.verses.length || range.to;
  const chosen = (data?.verses || []).slice(range.from - 1, range.to).map((x, i) => ({ n: range.from + i, text: cardLang === 'ar' ? x.ar : x.en }));
  const text = chosen.map((x) => (chosen.length > 1 ? `(${x.n}) ${x.text}` : x.text)).join(' ');
  // (the numbers kept left to right inside Arabic, or "3:16-18" shows as "18-3:16")
  const nums = `${chapter}:${range.from}${range.to > range.from ? `-${range.to}` : ''}`;
  const reference = `${bk ? bk[cardLang] : book} ${cardLang === 'ar' ? LTR_START + nums + LTR_END : nums}`;
  // move the first or the last verse, keeping at least one and at most MAX_VERSES
  const moveFrom = (d: number) => setRange((r) => { const from = Math.min(r.to, Math.max(1, r.from + d)); return { from, to: Math.min(r.to, from + MAX_VERSES - 1) }; });
  const moveTo = (d: number) => setRange((r) => ({ from: r.from, to: Math.max(r.from, Math.min(count, r.from + MAX_VERSES - 1, r.to + d)) }));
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
    await sheetWith(await capture(), title);
  };

  // Each app's own Android package: the picture goes straight to it. On iPhone each app's own link (SCHEMES, also
  // listed in app.json's LSApplicationQueriesSchemes) opens it; the share sheet is only the fallback.
  const SCHEMES: Record<string, string> = {
    facebook: 'fb', x: 'twitter', instagram: 'instagram', tiktok: 'tiktok', whatsapp: 'whatsapp', telegram: 'tg',
  };
  // Each app's Android packages (the first installed one gets the picture): main app first, then its lite/other edition.
  const PACKAGES: Record<string, string[]> = {
    facebook: ['com.facebook.katana', 'com.facebook.lite'], x: ['com.twitter.android'], instagram: ['com.instagram.android'],
    tiktok: ['com.zhiliaoapp.musically', 'com.ss.android.ugc.trill'], whatsapp: ['com.whatsapp', 'com.whatsapp.w4b'],
    telegram: ['org.telegram.messenger', 'org.telegram.messenger.web'],
  };
  // Apps that drop words sent with a picture: the caption goes on the clipboard so it can be pasted.
  const DROPS_TEXT = new Set(['facebook', 'instagram', 'tiktok']);

  /** The share sheet with the picture in it: the module's (picture itself) when there, else expo-sharing's (file). */
  const sheetWith = async (uri: string, label: string) => {
    if (Platform.OS === 'ios' && AgapeShare?.sheet) {
      await AgapeShare.sheet(uri, caption);
      return;
    }
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: label });
  };

  /**
   * iPhone. Tried on an iPhone 17 Pro Max with iOS 27, build 24 (2026-11-13): "More apps" (capture, then the share
   * sheet straight away) works, Instagram's own way works, and WhatsApp, Facebook, X, Telegram and TikTok did nothing.
   * Those five ran an "is it installed?" check and set a hint before the sheet (WhatsApp used its own "open in" menu,
   * which answered "shown" while nothing appeared, and left no hint). They then took exactly the "More apps" path.
   * Facebook (build 29, 2026-11-14): the share sheet with every app was not wanted. It now opens Facebook's own post
   * screen with only the picture (build 21 sent the picture with a link, and Facebook kept the link and lost the
   * picture); the share sheet only when Facebook is not on the phone or its screen did not open.
   */
  const shareToAppIos = async (target: Exclude<Target, 'sheet' | 'photos' | 'copy'>, uri: string) => {
    if (target === 'instagram' && AgapeShare?.instagram && AgapeShare.isInstalled(SCHEMES.instagram) && (await AgapeShare.instagram(uri).catch(() => false))) return;
    if (target === 'facebook' && AgapeShare?.facebook && (await AgapeShare.facebook(uri).catch(() => false))) return;
    await sheetWith(uri, BRAND[target].label);
  };

  /** Android: a SEND intent straight into that app with the picture (modules/agape-share), else the share sheet. */
  const shareToAppAndroid = async (target: Exclude<Target, 'sheet' | 'photos' | 'copy'>, uri: string) => {
    const app = BRAND[target].label;
    const pkg = AgapeShare?.installedPackage?.(PACKAGES[target]) ?? null;
    if (pkg && AgapeShare?.sendTo) {
      const contentUri = await FileSystem.getContentUriAsync(uri);
      if (await AgapeShare.sendTo(pkg, contentUri, caption).catch(() => false)) return;
    }
    setMessage(t(AgapeShare?.installedPackage && !pkg ? 'shareAppNotInstalled' : 'sharePickApp', { app }));
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: app });
  };

  const shareToApp = async (target: Exclude<Target, 'sheet' | 'photos' | 'copy'>) => {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') return shareImage(BRAND[target].label);
    const uri = await capture();
    if (DROPS_TEXT.has(target)) await Clipboard.setStringAsync(caption).catch(() => undefined);
    if (Platform.OS === 'ios') {
      // (on iPhone the hint is shown only once the share sheet has closed: see shareToAppIos)
      await shareToAppIos(target, uri);
      if (DROPS_TEXT.has(target)) setMessage(t('shareWordsCopied', { app: BRAND[target].label }));
      return;
    }
    if (DROPS_TEXT.has(target)) setMessage(t('shareWordsCopied', { app: BRAND[target].label }));
    await shareToAppAndroid(target, uri);
  };

  const run = async (target: Target) => {
    if (busy || !text) return;
    setBusy(target);
    setMessage('');
    try {
      void Haptics.selectionAsync().catch(() => undefined);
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
        case 'x':
        case 'whatsapp':
        case 'telegram':
        case 'instagram':
        case 'tiktok':
          await shareToApp(target);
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

  // the picture is painted from the English words of the verses (the reader agrees once to the helper's AI)
  const paint = async () => {
    if (painting || !data) return;
    const ok = await aiAllowed({ title: t('aiTitle'), body: t('aiBody'), allow: t('aiAllow'), deny: t('aiDeny') });
    if (!ok) return;
    setPainting(true);
    setWait(0);
    setMessage('');
    const ctrl = new AbortController();
    stopPaint.current = ctrl;
    try {
      const words = data.verses.slice(range.from - 1, range.to).map((x) => x.en).join(' ');
      const image = await makePicture(words, `${bk ? bk.en : book} ${nums}`, (w) => setWait(w.queue === -1 ? -1 : w.wait), ctrl.signal);
      if (!ctrl.signal.aborted) setPhoto(image);
    } catch {
      // no AI picture now (the free painters are busy, or offline): a Christian picture drawn here instead
      if (!ctrl.signal.aborted) {
        if (!photo && scene == null) newScene();
        setMessage(t('pictureBusy'));
      }
    } finally {
      if (!ctrl.signal.aborted) setPainting(false);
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
            <ShareCard ref={card} verses={chosen} reference={reference} lang={cardLang} styleIndex={styleIndex} photo={photo} scene={scene} />
          </View>
        </View>
      </View>

      <View style={styles.row}>
        <View style={styles.flex}>
          <Segmented value={cardLang} onChange={setCardLang} options={[{ value: 'ar' as Lang, label: 'العربية' }, { value: 'en' as Lang, label: 'English' }]} />
        </View>
      </View>

      <SectionTitle>{t('versesInPicture')}</SectionTitle>
      <View style={[styles.range, { flexDirection: uiLang === 'ar' ? 'row-reverse' : 'row' }]}>
        <Step label={t('fromVerse')} value={range.from} onLess={() => moveFrom(-1)} onMore={() => moveFrom(1)} lessOff={range.from <= 1} moreOff={range.from >= range.to} />
        <Step label={t('toVerse')} value={range.to} onLess={() => moveTo(-1)} onMore={() => moveTo(1)} lessOff={range.to <= range.from} moreOff={range.to >= count || range.to - range.from + 1 >= MAX_VERSES} />
      </View>

      <SectionTitle>{t('cardStyle')}</SectionTitle>
      <View style={[styles.styles, uiLang === 'ar' && styles.rev]}>
        {CARD_STYLES.map((s, i) => (
          <Pressable key={s.name} onPress={() => setPrefs({ cardStyle: i })} accessibilityLabel={s.name} style={[styles.swatch, { backgroundColor: s.colors[0], borderColor: i === styleIndex ? c.tint : c.border, borderWidth: i === styleIndex ? 3 : 1 }]}>
            <View style={[styles.swatchInner, { backgroundColor: s.colors[1] }]} />
          </Pressable>
        ))}
      </View>

      <SectionTitle>{t('christianPicture')}</SectionTitle>
      <View style={[styles.pictureRow, { flexDirection: uiLang === 'ar' ? 'row-reverse' : 'row' }]}>
        <Pressable onPress={newScene} accessibilityRole="button" style={[styles.pictureBtn, { backgroundColor: c.tint, flexDirection: uiLang === 'ar' ? 'row-reverse' : 'row' }]}>
          <Icon name="palette" color={c.dark ? '#18130e' : '#fff'} size={18} />
          <Text style={{ color: c.dark ? '#18130e' : '#fff', fontWeight: '700' }}>{scene == null ? t('christianPicture') : t('newScene')}</Text>
        </Pressable>
        {pictures.data ? (
          <Pressable onPress={() => void paint()} disabled={painting} accessibilityRole="button" style={[styles.pictureBtn, { backgroundColor: c.chip, opacity: painting ? 0.7 : 1, flexDirection: uiLang === 'ar' ? 'row-reverse' : 'row' }]}>
            {painting ? <ActivityIndicator color={c.tint} /> : <Icon name="sparkles" color={c.tint} size={18} />}
            <Text style={{ color: c.tint, fontWeight: '700' }}>{painting ? (wait === -1 ? t('aiWaitPainter') : wait > 3 ? t('aiWait', { s: Math.round(wait) }) : t('aiWaitShort')) : photo ? t('anotherPicture') : t('aiPicture')}</Text>
          </Pressable>
        ) : null}
        {(photo || scene != null) && !painting ? (
          <Pressable
            onPress={() => {
              setPhoto(null);
              setScene(null);
            }}
            accessibilityRole="button"
            style={[styles.pictureBtn, { backgroundColor: c.chip }]}>
            <Text style={{ color: c.tint, fontWeight: '700' }}>{t('noPicture')}</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={[styles.hint, { color: c.muted, textAlign: uiLang === 'ar' ? 'right' : 'left' }]}>{t('pictureHint')}</Text>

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

const MAX_VERSES = 12;
// Unicode left-to-right isolate (LRI ... PDI): numbers that stay in their order inside Arabic text
const LTR_START = String.fromCharCode(0x2066);
const LTR_END = String.fromCharCode(0x2069);

// a verse number with − and + (the first or the last verse in the picture)
function Step({ label, value, onLess, onMore, lessOff, moreOff }: { label: string; value: number; onLess: () => void; onMore: () => void; lessOff: boolean; moreOff: boolean }) {
  const c = useTheme();
  const rtl = useLang() === 'ar';
  return (
    <View style={[styles.step, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={{ color: c.muted, fontSize: 12, fontWeight: '700' }}>{label}</Text>
      <View style={[styles.stepRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Pressable onPress={onLess} disabled={lessOff} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${label} −`} style={[styles.stepBtn, { backgroundColor: c.chip, opacity: lessOff ? 0.35 : 1 }]}>
          <Text style={{ color: c.tint, fontSize: 20, fontWeight: '800' }}>−</Text>
        </Pressable>
        <Text style={{ color: c.text, fontSize: 20, fontWeight: '800', minWidth: 36, textAlign: 'center' }}>{value}</Text>
        <Pressable onPress={onMore} disabled={moreOff} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${label} +`} style={[styles.stepBtn, { backgroundColor: c.chip, opacity: moreOff ? 0.35 : 1 }]}>
          <Text style={{ color: c.tint, fontSize: 20, fontWeight: '800' }}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 16, paddingBottom: 48 },
  range: { gap: 10 },
  pictureRow: { gap: 10, flexWrap: 'wrap' },
  hint: { fontSize: 12, marginTop: 8 },
  pictureBtn: { alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 14 },
  step: { flex: 1, alignItems: 'center', gap: 8, paddingVertical: 10, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  stepRow: { alignItems: 'center', gap: 12 },
  stepBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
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
