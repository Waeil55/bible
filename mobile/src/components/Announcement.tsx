// The platform owner's message to everyone, at the top of Today, until it ends or the reader closes it.
import { Text } from '@/components/ScaledText';
import { Pressable, StyleSheet, View } from 'react-native';

import { currentAnnouncement } from '../lib/church';
import { cloudConfigured } from '../lib/config';
import { useAsync, useLang, useT, useTheme } from '../lib/hooks';
import { setPrefs, useApp } from '../lib/store';
import { Icon } from './Icon';

export function Announcement() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const seen = useApp((s) => s.prefs.announcementSeen);
  // Nothing to show is the usual case, and an error here must never trouble the reader.
  const { data } = useAsync(() => (cloudConfigured() ? currentAnnouncement().catch(() => null) : Promise.resolve(null)), []);
  if (!data || data.id === seen) return null;
  const text = rtl ? data.ar || data.en : data.en || data.ar;
  if (!text) return null;
  return (
    <View style={[styles.card, { backgroundColor: c.chip, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row' }]} accessibilityRole="alert">
      <Icon name="bell" size={20} color={c.tint} />
      <Text selectable style={[styles.text, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{text}</Text>
      <Pressable onPress={() => setPrefs({ announcementSeen: data.id })} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('owAnnClose')}>
        <Icon name="close" size={16} color={c.muted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'flex-start', gap: 10, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  text: { flex: 1, fontSize: 15, lineHeight: 22 },
});
