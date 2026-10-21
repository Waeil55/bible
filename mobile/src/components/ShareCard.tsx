// The picture made when a verse is shared: the verse, its reference, the app's name and, at the foot,
// "Download the Holy Bible app" with two small QR codes (App Store and Google Play).
import { LinearGradient } from 'expo-linear-gradient';
import { forwardRef } from 'react';
import { type HostInstance, Image, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { CONFIG } from '../lib/config';
import { t } from '../lib/i18n';
import type { Lang } from '../lib/types';

export const CARD_STYLES = [
  { name: 'parchment', colors: ['#f7efdf', '#ead7b3'] as const, text: '#2b1d0e', accent: '#7a2e12', soft: 'rgba(122,46,18,0.10)', qrBg: '#fffaf0' },
  { name: 'night', colors: ['#1c140d', '#3a2410'] as const, text: '#f3e6c8', accent: '#e0b058', soft: 'rgba(224,176,88,0.14)', qrBg: '#fffaf0' },
  { name: 'royal', colors: ['#4a1a0a', '#8a3a16'] as const, text: '#fff8ea', accent: '#f1c76b', soft: 'rgba(255,240,210,0.14)', qrBg: '#fffaf0' },
  { name: 'light', colors: ['#ffffff', '#efe9dd'] as const, text: '#1d1710', accent: '#8a3a16', soft: 'rgba(138,58,22,0.08)', qrBg: '#ffffff' },
] as const;

export const CARD_W = 360;
export const CARD_H = 450; // 4:5, the shape Instagram, Facebook and X show in full

interface Props {
  text: string;
  reference: string;
  lang: Lang;
  styleIndex: number;
}

/** Font size that keeps a long verse inside the card. */
function fit(len: number, ar: boolean): number {
  const base = ar ? 26 : 23;
  if (len < 90) return base + 4;
  if (len < 160) return base;
  if (len < 260) return base - 4;
  if (len < 380) return base - 7;
  return base - 9;
}

export const ShareCard = forwardRef<HostInstance, Props>(function ShareCard({ text, reference, lang, styleIndex }, ref) {
  const s = CARD_STYLES[styleIndex % CARD_STYLES.length];
  const ar = lang === 'ar';
  const size = fit(text.length, ar);
  const font = ar ? 'Amiri_400Regular' : 'CrimsonPro_400Regular';
  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <LinearGradient colors={s.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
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
          {ar ? `«${text}»` : `“${text}”`}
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
