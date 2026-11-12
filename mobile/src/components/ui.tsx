// Small building blocks shared by every screen.
import { Text, TextInput } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useRef, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, type ScrollViewProps, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { useLang, useT, useTheme } from '../lib/hooks';
import { useButtonsRoom } from './AskFab';
import { Icon, type IconName } from './Icon';

/** A readable column: the whole width on phones, centred and at most 760 points wide on tablets and the web. */
export const wide = { width: '100%', maxWidth: 760, alignSelf: 'center' } as const;

// bottom: room to leave at the foot (a tab, under the floating tab bar); by default enough to clear the round buttons
/** A screen's page. `clear`: no page colour of its own (it lies on a reading page's paper); `gutter`: its side margin. */
export function Page({ children, scroll = true, padded = true, bottom, clear, gutter, ref, ...rest }: { children: ReactNode; scroll?: boolean; padded?: boolean; bottom?: number; clear?: boolean; gutter?: number; ref?: Ref<ScrollView> } & ScrollViewProps) {
  const c = useTheme();
  const room = useButtonsRoom();
  const bg = clear ? 'transparent' : c.bg;
  const side = gutter != null && padded ? { paddingHorizontal: gutter } : null;
  if (!scroll) return <View style={[styles.flex, { backgroundColor: bg }]}><View style={[styles.flex, wide, padded && styles.pad, side]}>{children}</View></View>;
  return (
    <ScrollView ref={ref} style={{ backgroundColor: bg }} contentContainerStyle={[padded && styles.pad, side, styles.bottom, wide, { paddingBottom: bottom ?? Math.max(48, room) }]} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" {...rest}>
      {children}
    </ScrollView>
  );
}

export function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  const c = useTheme();
  const lang = useLang();
  return (
    <View style={styles.titleWrap}>
      <Text style={[styles.title, { color: c.text, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{children}</Text>
      {sub ? <Text style={[styles.sub, { color: c.muted, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{sub}</Text> : null}
    </View>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  const c = useTheme();
  const lang = useLang();
  return <Text style={[styles.section, { color: c.muted, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{children}</Text>;
}

export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return <View style={[styles.group, { backgroundColor: c.card, borderColor: c.border }, style]}>{children}</View>;
}

export function Row({ icon, title, detail, onPress, right, last, danger }: { icon?: IconName; title: ReactNode; detail?: ReactNode; onPress?: () => void; right?: ReactNode; last?: boolean; danger?: boolean }) {
  const c = useTheme();
  const lang = useLang();
  const rtl = lang === 'ar';
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.row, { flexDirection: rtl ? 'row-reverse' : 'row', borderBottomColor: c.border, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, opacity: pressed ? 0.6 : 1 }]}>
      {icon ? <Icon name={icon} color={danger ? '#c0392b' : c.tint} size={21} /> : null}
      <View style={[styles.flex, { alignItems: rtl ? 'flex-end' : 'flex-start' }]}>
        <Text style={[styles.rowTitle, { color: danger ? '#c0392b' : c.text, textAlign: rtl ? 'right' : 'left' }]}>{title}</Text>
        {detail ? <Text style={[styles.rowDetail, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{detail}</Text> : null}
      </View>
      {right ?? (onPress ? <Icon name={rtl ? 'left' : 'right'} color={c.muted} size={16} /> : null)}
    </Pressable>
  );
}

export function Button({ title, onPress, icon, kind = 'primary', disabled, small }: { title: string; onPress: () => void; icon?: IconName; kind?: 'primary' | 'ghost' | 'soft'; disabled?: boolean; small?: boolean }) {
  const c = useTheme();
  const bg = kind === 'primary' ? c.tint : kind === 'soft' ? c.chip : 'transparent';
  const fg = kind === 'primary' ? (c.dark ? '#18130e' : '#fff') : c.tint;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.btn, small && styles.btnSmall, { backgroundColor: bg, borderColor: kind === 'ghost' ? c.tint : 'transparent', opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }]}>
      {icon ? <Icon name={icon} color={fg} size={small ? 16 : 19} /> : null}
      <Text style={[styles.btnText, small && styles.btnTextSmall, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

/** A choice of a few options side by side, the first one on the right in Arabic. */
export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const c = useTheme();
  const rtl = useLang() === 'ar';
  return (
    <View style={[styles.seg, { backgroundColor: c.chip, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={String(o.value)} onPress={() => onChange(o.value)} style={[styles.segItem, on && { backgroundColor: c.card, shadowOpacity: 0.12 }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
            <Text numberOfLines={1} style={[styles.segText, { color: on ? c.tint : c.muted, fontWeight: on ? '700' : '500' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, onPress, active }: { label: string; onPress: () => void; active?: boolean }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.chip, { backgroundColor: active ? c.tint : c.chip, opacity: pressed ? 0.7 : 1 }]}>
      <Text style={{ color: active ? (c.dark ? '#18130e' : '#fff') : c.tint, fontSize: 14, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

/** A sideways row of chips. In Arabic the first chip sits at the right edge, and until the reader drags the row it
 *  stays scrolled to that edge (also when the chips arrive or change width a moment later). */
export function ChipRow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const rtl = useLang() === 'ar';
  const ref = useRef<ScrollView>(null);
  const moved = useRef(false);
  const place = () => {
    if (!moved.current && rtl) ref.current?.scrollToEnd({ animated: false });
  };
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={place}
      onContentSizeChange={place}
      onScrollBeginDrag={() => (moved.current = true)}
      contentContainerStyle={[styles.chipRow, style, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      {children}
    </ScrollView>
  );
}

export function Loading({ label }: { label?: string }) {
  const c = useTheme();
  const t = useT();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={c.tint} />
      <Text style={{ color: c.muted, marginTop: 10 }}>{label ?? t('loading')}</Text>
    </View>
  );
}

export function ErrorView({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const c = useTheme();
  const t = useT();
  return (
    <View style={styles.center}>
      <Text style={{ color: c.text, textAlign: 'center', marginBottom: 6, fontSize: 16 }}>{t('offlineError')}</Text>
      <Text style={{ color: c.muted, textAlign: 'center', marginBottom: 14, fontSize: 13 }}>{error.message}</Text>
      {onRetry ? <Button title={t('retry')} onPress={onRetry} icon="sync" kind="soft" /> : null}
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  const c = useTheme();
  return (
    <View style={styles.center}>
      <Text style={{ color: c.muted, textAlign: 'center', fontSize: 15, lineHeight: 22 }}>{text}</Text>
    </View>
  );
}

/**
 * The X that closes a pop-up: every screen shown over another (its header) and every sheet has one, so nobody has to
 * know to swipe down. Without onPress it goes back (or to the start, when the screen was opened by a link).
 */
export function CloseButton({ onPress, style }: { onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const t = useT();
  const close = () => {
    if (onPress) return onPress();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  return (
    <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('close')} style={({ pressed }) => [styles.close, { backgroundColor: c.chip, opacity: pressed ? 0.6 : 1 }, style]}>
      <Icon name="close" color={c.text} size={16} />
    </Pressable>
  );
}

export function Field(props: TextInputProps) {
  const c = useTheme();
  const lang = useLang();
  return (
    <TextInput
      placeholderTextColor={c.muted}
      {...props}
      style={[styles.field, { color: c.text, backgroundColor: c.card, borderColor: c.border, textAlign: lang === 'ar' ? 'right' : 'left' }, props.style]}
    />
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { paddingHorizontal: 16, paddingTop: 12 },
  bottom: { paddingBottom: 48 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, minHeight: 220 },
  titleWrap: { marginBottom: 14 },
  title: { fontSize: 26, fontWeight: '800' },
  sub: { fontSize: 14, marginTop: 4, lineHeight: 20 },
  section: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 22, marginBottom: 8, marginHorizontal: 4 },
  group: { borderRadius: 14, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  row: { alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13, minHeight: 50 },
  rowTitle: { fontSize: 16, fontWeight: '500' },
  rowDetail: { fontSize: 13, marginTop: 2 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 13, borderRadius: 13, borderWidth: 1 },
  btnSmall: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  btnText: { fontSize: 16, fontWeight: '700' },
  btnTextSmall: { fontSize: 14 },
  seg: { flexDirection: 'row', borderRadius: 11, padding: 3 },
  segItem: { flex: 1, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 9, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowRadius: 3, shadowOpacity: 0 },
  segText: { fontSize: 14 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999 },
  chipRow: { flexGrow: 1, gap: 8, paddingVertical: 2 },
  field: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  close: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
