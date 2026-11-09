// "Aa": the reader's own settings, at hand while reading: text size, line spacing, the reading styles and the themes
// (the whole reading look is in app/reading.tsx), verse numbers, keeping the screen on, and read mode (the bars hide and
// the text fills the screen).
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLang, useT, useTheme } from '../lib/hooks';
import { currentStyle, STYLES, styleSettings } from '../lib/look';
import { setPrefs, useApp } from '../lib/store';
import { onTint } from '../lib/theme';
import { Icon, type IconName } from './Icon';
import { StyleCard, styleLook, ThemeStrip, useLookPrefs, usePreviewVerses } from './LookParts';
import { ChipRow, CloseButton } from './ui';

const round = (n: number) => Math.round(n * 100) / 100;

export function ReaderSettings({ open, onClose, onReadMode }: { open: boolean; onClose: () => void; onReadMode: () => void }) {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const insets = useSafeAreaInsets();
  const p = useApp((s) => s.prefs);
  const row = rtl ? 'row-reverse' : 'row';
  const lp = useLookPrefs();
  const inUse = currentStyle(lp);
  const phoneDark = useColorScheme() === 'dark';
  const arabic = p.readLang === 'ar';
  const verses = usePreviewVerses(arabic);
  const openLook = () => {
    onClose();
    router.push('/reading');
  };

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('close')} />
      <View style={[styles.sheet, { backgroundColor: c.card, paddingBottom: insets.bottom + 16 }]}>
        <View style={[styles.grab, { backgroundColor: c.border }]} />
        <CloseButton onPress={onClose} style={[styles.x, rtl ? { left: 14 } : { right: 14 }]} />
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollIn}>
        <Stepper icon="textSize" label={t('textSize')} value={`${Math.round(p.fontScale * 100)}%`} minus={() => setPrefs({ fontScale: Math.max(0.8, round(p.fontScale - 0.1)) })} plus={() => setPrefs({ fontScale: Math.min(1.8, round(p.fontScale + 0.1)) })} />
        <Stepper icon="scroll" label={t('lineSpacing')} value={`${Math.round(p.lineSpacing * 100)}%`} minus={() => setPrefs({ lineSpacing: Math.max(0.85, round(p.lineSpacing - 0.1)) })} plus={() => setPrefs({ lineSpacing: Math.min(1.6, round(p.lineSpacing + 0.1)) })} />
        <Text style={[styles.head, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('lookStyles')}</Text>
        <ChipRow style={styles.styles}>
          {STYLES.map((s) => (
            <StyleCard key={s.id} style={s} look={styleLook(s, lp, phoneDark)} verses={verses} arabic={arabic} selected={inUse?.id === s.id} inUse={false} onPress={() => setPrefs(styleSettings(s))} width={132} />
          ))}
        </ChipRow>
        <Text style={[styles.head, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('lookThemes')}</Text>
        <ThemeStrip />
        <Pressable onPress={openLook} accessibilityRole="button" style={[styles.line, { flexDirection: row }]}>
          <Icon name="sparkles" size={18} color={c.muted} />
          <Text style={[styles.label, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{t('lookOpen')}</Text>
          <Icon name={rtl ? 'left' : 'right'} size={14} color={c.muted} />
        </Pressable>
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
          <Icon name="fullscreen" size={18} color={onTint(c)} />
          <Text style={{ color: onTint(c), fontWeight: '800', fontSize: 15 }}>{t('readMode')}</Text>
        </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

export function Stepper({ icon, label, value, minus, plus }: { icon: IconName; label: string; value: string; minus: () => void; plus: () => void }) {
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
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 18, paddingTop: 8, gap: 6, maxHeight: '88%' },
  scroll: { flexGrow: 0 },
  scrollIn: { gap: 6 },
  head: { fontSize: 12.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 6 },
  styles: { gap: 10, paddingVertical: 4 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: 8 },
  x: { position: 'absolute', top: 12, zIndex: 1 },
  line: { alignItems: 'center', gap: 10, minHeight: 50 },
  label: { flex: 1, fontSize: 16 },
  stepper: { alignItems: 'center', gap: 10 },
  step: { width: 40, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 22, fontWeight: '700' },
  value: { minWidth: 48, textAlign: 'center', fontWeight: '700', fontVariant: ['tabular-nums'] },
  readMode: { marginTop: 10, alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 14 },
});
