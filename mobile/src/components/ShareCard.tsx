// The picture made when verses are shared: the verse (or several, each with its number), the reference, the app's
// name and, at the foot, "Download the Holy Bible app" with two small QR codes (App Store and Google Play). An optional
// picture goes behind it, darkened so the words stay clear: a photo made by the helper's AI, or a Christian scene drawn
// in the app (components/ScenePicture.tsx).
import { Text } from '@/components/ScaledText';
import { LinearGradient } from 'expo-linear-gradient';
import { forwardRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { CONFIG } from '../lib/config';
import { t } from '../lib/i18n';
import { ScenePicture } from './ScenePicture';
import type { Lang } from '../lib/types';
import { bibleFont } from '../lib/theme';

export const CARD_STYLES = [
  { name: 'parchment', colors: ['#f7efdf', '#ead7b3'] as const, text: '#2b1d0e', accent: '#7a2e12', soft: 'rgba(122,46,18,0.10)', qrBg: '#fffaf0' },
  { name: 'night', colors: ['#1c140d', '#3a2410'] as const, text: '#f3e6c8', accent: '#e0b058', soft: 'rgba(224,176,88,0.14)', qrBg: '#fffaf0' },
  { name: 'royal', colors: ['#4a1a0a', '#8a3a16'] as const, text: '#fff8ea', accent: '#f1c76b', soft: 'rgba(255,240,210,0.14)', qrBg: '#fffaf0' },
  { name: 'light', colors: ['#ffffff', '#efe9dd'] as const, text: '#1d1710', accent: '#8a3a16', soft: 'rgba(138,58,22,0.08)', qrBg: '#ffffff' },
] as const;

export const CARD_W = 360;
export const CARD_H = 450; // 4:5, the shape Instagram, Facebook and X show in full

interface Props {
  /** the verses, each with its number (one verse: shown without its number) */
  verses: { n: number; text: string }[];
  reference: string;
  lang: Lang;
  styleIndex: number;
  /** a picture behind the card (a file or data address), or none */
  photo?: string | null;
  /** a Christian scene drawn behind the card (its number), when there is no photo */
  scene?: number | null;
}

/** Font size that keeps a long verse inside the card. */
function fit(len: number, ar: boolean): number {
  const base = ar ? 24 : 23;
  if (len < 90) return base + 4;
  if (len < 160) return base;
  if (len < 260) return base - 4;
  if (len < 380) return base - 7;
  if (len < 520) return base - 9;
  if (len < 760) return base - 11;
  if (len < 1000) return base - 13;
  return base - 15;
}

export const ShareCard = forwardRef<View, Props>(function ShareCard({ verses, reference, lang, styleIndex, photo, scene = null }, ref) {
  const base = CARD_STYLES[styleIndex % CARD_STYLES.length];
  // over a picture: light words on a dark veil, whatever the style
  const pictured = Boolean(photo) || scene != null;
  const s = pictured ? { ...base, text: '#fffaf0', accent: '#f1c76b', soft: 'rgba(0,0,0,0.38)' } : base;
  const ar = lang === 'ar';
  const many = verses.length > 1;
  const size = fit(verses.reduce((n, v) => n + v.text.length + (many ? 4 : 0), 0), ar);
  const font = bibleFont(ar);
  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <LinearGradient colors={s.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {photo ? (
        <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : scene != null ? (
        <View style={StyleSheet.absoluteFill}>
          <ScenePicture n={scene} />
        </View>
      ) : null}
      {pictured ? <LinearGradient colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.7)']} style={StyleSheet.absoluteFill} /> : null}
      <View style={[styles.top, { flexDirection: ar ? 'row-reverse' : 'row' }]}>
        <Image source={require('../../assets/images/logo.png')} style={styles.logo} />
        <Text style={[styles.brand, { color: s.accent, fontFamily: ar ? 'Amiri_700Bold' : undefined }]}>{t(lang, 'appName')}</Text>
      </View>

      <View style={styles.body}>
        <Text style={[styles.orn, { color: s.accent }]}>✦</Text>
        <Text
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          style={[styles.verse, { color: s.text, fontSize: size, lineHeight: size * (ar ? 1.75 : 1.4), fontFamily: font, writingDirection: ar ? 'rtl' : 'ltr' }]}>
          {ar ? '«' : '“'}
          {verses.map((v, i) => (
            <Text key={v.n}>
              {many ? <Text style={{ color: s.accent, fontSize: size * 0.62 }}>{`${v.n} `}</Text> : null}
              {v.text}
              {i < verses.length - 1 ? ' ' : ''}
            </Text>
          ))}
          {ar ? '»' : '”'}
        </Text>
        <Text style={[styles.ref, { color: s.accent, fontFamily: ar ? 'Amiri_700Bold' : 'CrimsonPro_600SemiBold' }]}>{reference}</Text>
      </View>

      <View style={[styles.foot, { backgroundColor: s.soft }]}>
        <View style={styles.footText}>
          <Text numberOfLines={2} style={[styles.download, { color: s.text, textAlign: ar ? 'right' : 'left' }]}>{t(lang, 'downloadApp')}</Text>
          <Text style={[styles.stores, { color: s.accent, textAlign: ar ? 'right' : 'left' }]}>{ar ? 'آب ستور · جوجل بلاي' : 'App Store · Google Play'}</Text>
        </View>
        <View style={styles.qrs}>
          <View style={styles.qrBox}>
            <View style={[styles.qrPad, { backgroundColor: s.qrBg }]}>
              <QRCode value={CONFIG.iosUrl} size={44} color="#1d1710" backgroundColor={s.qrBg} ecl="M" quietZone={0} />
            </View>
            <Text style={[styles.qrLabel, { color: s.text }]}>{ar ? 'آيفون' : 'iPhone'}</Text>
          </View>
          <View style={styles.qrBox}>
            <View style={[styles.qrPad, { backgroundColor: s.qrBg }]}>
              <QRCode value={CONFIG.androidUrl} size={44} color="#1d1710" backgroundColor={s.qrBg} ecl="M" quietZone={0} />
            </View>
            <Text style={[styles.qrLabel, { color: s.text }]}>{ar ? 'أندرويد' : 'Android'}</Text>
          </View>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { width: CARD_W, height: CARD_H, borderRadius: 0, overflow: 'hidden', padding: 22, justifyContent: 'space-between' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 28, height: 28, borderRadius: 7 },
  brand: { fontSize: 15, fontWeight: '800', letterSpacing: 0.5 },
  body: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 10 },
  orn: { fontSize: 16, marginBottom: 8, opacity: 0.85 },
  verse: { textAlign: 'center' },
  ref: { fontSize: 17, marginTop: 14, textAlign: 'center' },
  foot: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, padding: 10, gap: 10 },
  footText: { flex: 1 },
  download: { fontSize: 14, fontWeight: '800', lineHeight: 19 },
  stores: { fontSize: 11, marginTop: 3, fontWeight: '600' },
  qrs: { flexDirection: 'row', gap: 8 },
  qrBox: { alignItems: 'center' },
  qrPad: { padding: 4, borderRadius: 6 },
  qrLabel: { fontSize: 9, marginTop: 3, fontWeight: '700' },
});
