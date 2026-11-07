// "Aa": the reader's own settings, at hand while reading: text size, line spacing, theme, verse numbers, keeping the
// screen on, and read mode (the bars hide and the text fills the screen).
import { router } from 'expo-router';
import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLang, useT, useTheme } from '../lib/hooks';
import { setPrefs, useApp, type Prefs } from '../lib/store';
import { Icon, type IconName } from './Icon';
import { CloseButton } from './ui';

const round = (n: number) => Math.round(n * 100) / 100;

export function ReaderSettings({ open, onClose, onReadMode }: { open: boolean; onClose: () => void; onReadMode: () => void }) {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const insets = useSafeAreaInsets();
  const p = useApp((s) => s.prefs);
  const row = rtl ? 'row-reverse' : 'row';
  const themes: { v: Prefs['theme']; label: string; bg: string; fg: string }[] = [
    { v: 'classic', label: t('thClassic'), bg: '#f4ecdc', fg: '#2b1d0e' },
    { v: 'light', label: t('thLight'), bg: '#ffffff', fg: '#16130f' },
    { v: 'dark', label: t('thDark'), bg: '#18130e', fg: '#efe4cf' },
    { v: 'system', label: t('thSystem'), bg: '#8a7a66', fg: '#ffffff' },
  ];

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('close')} />
      <View style={[styles.sheet, { backgroundColor: c.card, paddingBottom: insets.bottom + 16 }]}>
        <View style={[styles.grab, { backgroundColor: c.border }]} />
        <CloseButton onPress={onClose} style={[styles.x, rtl ? { left: 14 } : { right: 14 }]} />
        <Stepper icon="textSize" label={t('textSize')} value={`${Math.round(p.fontScale * 100)}%`} minus={() => setPrefs({ fontScale: Math.max(0.8, round(p.fontScale - 0.1)) })} plus={() => setPrefs({ fontScale: Math.min(1.8, round(p.fontScale + 0.1)) })} />
        <Stepper icon="scroll" label={t('lineSpacing')} value={`${Math.round(p.lineSpacing * 100)}%`} minus={() => setPrefs({ lineSpacing: Math.max(0.85, round(p.lineSpacing - 0.1)) })} plus={() => setPrefs({ lineSpacing: Math.min(1.6, round(p.lineSpacing + 0.1)) })} />
        <View style={[styles.themes, { flexDirection: row }]}>
          {themes.map((th) => (
            <Pressable key={th.v} onPress={() => setPrefs({ theme: th.v })} accessibilityRole="radio" accessibilityState={{ selected: p.theme === th.v }} style={[styles.theme, { backgroundColor: th.bg, borderColor: p.theme === th.v ? c.tint : c.border }]}>
              <Text style={{ color: th.fg, fontWeight: '700', fontSize: 13 }}>{th.label}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          onPress={() => {
            onClose();
            router.push('/versions');
          }}
          accessibilityRole="button"
          style={[styles.line, { flexDirection: row }]}>
          <Icon name="globe" size={18} color={c.muted} />
          <Text style={[styles.label, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{t('versions')}</Text>
          <Icon name={rtl ? 'left' : 'right'} size={14} color={c.muted} />
        </Pressable>
        <Pressable
          onPress={() => {
            onClose();
            router.push({ pathname: '/versions', params: { pick: 'second' } });
          }}
          accessibilityRole="button"
          style={[styles.line, { flexDirection: row }]}>
          <Icon name="book" size={18} color={c.muted} />
          <Text style={[styles.label, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{t('parallelVersion')}</Text>
          <Icon name={rtl ? 'left' : 'right'} size={14} color={c.muted} />
        </Pressable>
        <View style={[styles.line, { flexDirection: row }]}>
          <Icon name="info" size={18} color={c.muted} />
          <Text style={[styles.label, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{t('verseNumbers')}</Text>
          <Switch value={p.verseNumbers} onValueChange={(v) => setPrefs({ verseNumbers: v })} trackColor={{ true: c.tint, false: c.border }} />
        </View>
        <View style={[styles.line, { flexDirection: row }]}>
          <Icon name="eye" size={18} color={c.muted} />
          <Text style={[styles.label, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{t('keepAwake')}</Text>
          <Switch value={p.keepAwake} onValueChange={(v) => setPrefs({ keepAwake: v })} trackColor={{ true: c.tint, false: c.border }} />
        </View>
        <Pressable
          onPress={() => {
            onClose();
            onReadMode();
          }}
          accessibilityRole="button"
          style={({ pressed }) => [styles.readMode, { backgroundColor: c.tint, flexDirection: row, opacity: pressed ? 0.8 : 1 }]}>
          <Icon name="fullscreen" size={18} color={c.dark ? '#18130e' : '#fff'} />
          <Text style={{ color: c.dark ? '#18130e' : '#fff', fontWeight: '800', fontSize: 15 }}>{t('readMode')}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

function Stepper({ icon, label, value, minus, plus }: { icon: IconName; label: string; value: string; minus: () => void; plus: () => void }) {
  const c = useTheme();
  const rtl = useLang() === 'ar';
  const row = rtl ? 'row-reverse' : 'row';
  return (
    <View style={[styles.line, { flexDirection: row }]}>
      <Icon name={icon} size={18} color={c.muted} />
      <Text style={[styles.label, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{label}</Text>
      <View style={[styles.stepper, { flexDirection: row }]}>
        <Pressable onPress={minus} style={[styles.step, { backgroundColor: c.chip }]} accessibilityRole="button" accessibilityLabel={`${label} −`}>
          <Text style={[styles.stepText, { color: c.tint }]}>−</Text>
        </Pressable>
        <Text style={[styles.value, { color: c.text }]}>{value}</Text>
        <Pressable onPress={plus} style={[styles.step, { backgroundColor: c.chip }]} accessibilityRole="button" accessibilityLabel={`${label} +`}>
          <Text style={[styles.stepText, { color: c.tint }]}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.28)' },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 18, paddingTop: 8, gap: 6 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: 8 },
  x: { position: 'absolute', top: 12, zIndex: 1 },
  line: { alignItems: 'center', gap: 10, minHeight: 50 },
  label: { flex: 1, fontSize: 16 },
  stepper: { alignItems: 'center', gap: 10 },
  step: { width: 40, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 22, fontWeight: '700' },
  value: { minWidth: 48, textAlign: 'center', fontWeight: '700', fontVariant: ['tabular-nums'] },
  themes: { gap: 8, marginVertical: 6 },
  theme: { flex: 1, height: 44, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  readMode: { marginTop: 10, alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 14 },
});
