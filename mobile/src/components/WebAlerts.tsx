// The iPhone's alerts, text prompts and action sheets, for the app on the web (askholybible.com/m/). There
// react-native-web's Alert.alert does nothing, so every question (delete, block, leave a church, the AI permission) and
// every message was lost. installWebAlerts() makes Alert.alert and Alert.prompt work as on iOS, showActionSheet stands in
// for ActionSheetIOS, and <WebAlerts /> (root layout) shows them one at a time, in the iPhone's look.
import { Text, TextInput } from '@/components/ScaledText';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Alert, Animated, Easing, Modal, Platform, Pressable, StyleSheet, View, type AlertButton } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT, useTheme } from '../lib/hooks';

type Button = { text?: string; style?: AlertButton['style']; isPreferred?: boolean; onPress?: (value?: string) => void };
type Item =
  | { id: number; kind: 'alert'; title: string; message?: string; buttons: Button[] | null; prompt?: { value: string; secure: boolean } }
  | { id: number; kind: 'sheet'; title?: string; options: string[]; cancel?: number; destructive: number[]; onPick: (i: number) => void };

let queue: Item[] = [];
let next = 1;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
// (Omit over each kind of item)
type Without<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type NewItem = Without<Item, 'id'>;
const push = (item: NewItem) => {
  queue = [...queue, { ...item, id: next++ } as Item];
  changed();
};
const pop = () => {
  queue = queue.slice(1);
  changed();
};

/** Alert.alert and Alert.prompt as on iOS, on the web only (once, before anything is shown). */
export function installWebAlerts() {
  if (Platform.OS !== 'web') return;
  const A = Alert as unknown as { alert: unknown; prompt: unknown };
  A.alert = (title: string, message?: string, buttons?: Button[]) =>
    push({ kind: 'alert', title: title || '', message: message || undefined, buttons: buttons?.length ? buttons : null });
  A.prompt = (title: string, message?: string, then?: ((text: string) => void) | Button[], type?: string, defaultValue?: string) =>
    push({
      kind: 'alert',
      title: title || '',
      message: message || undefined,
      // a callback gets the text from OK; buttons get it in their own onPress (iOS)
      buttons: typeof then === 'function' ? [{ text: undefined, style: 'cancel' }, { text: undefined, onPress: (v?: string) => then(v ?? '') }] : then?.length ? then : null,
      prompt: { value: defaultValue || '', secure: type === 'secure-text' },
    });
}

/** ActionSheetIOS.showActionSheetWithOptions for the web. */
export function showActionSheet(o: { title?: string; options: string[]; cancelButtonIndex?: number; destructiveButtonIndex?: number | number[] }, onPick: (i: number) => void) {
  const d = o.destructiveButtonIndex;
  push({ kind: 'sheet', title: o.title, options: o.options, cancel: o.cancelButtonIndex, destructive: d == null ? [] : Array.isArray(d) ? d : [d], onPick });
}

export function WebAlerts() {
  const item = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => queue[0],
    () => queue[0],
  );
  if (Platform.OS !== 'web' || !item) return null;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => undefined}>
      {item.kind === 'alert' ? <AlertBox key={item.id} item={item} /> : <Sheet key={item.id} item={item} />}
    </Modal>
  );
}

// the iOS system colours (light, dark)
const ios = (dark: boolean) => ({
  panel: dark ? 'rgba(44,44,46,0.97)' : 'rgba(242,242,242,0.97)',
  solid: dark ? '#2c2c2e' : '#ffffff',
  text: dark ? '#ffffff' : '#000000',
  muted: dark ? 'rgba(235,235,245,0.6)' : 'rgba(60,60,67,0.6)',
  line: dark ? 'rgba(84,84,88,0.65)' : 'rgba(60,60,67,0.29)',
  blue: dark ? '#0a84ff' : '#007aff',
  red: dark ? '#ff453a' : '#ff3b30',
  pressed: dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)',
  field: dark ? '#1c1c1e' : '#ffffff',
});

function AlertBox({ item }: { item: Extract<Item, { kind: 'alert' }> }) {
  const c = ios(useTheme().dark);
  const t = useT();
  const [value, setValue] = useState(item.prompt?.value ?? '');
  const [appear] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(appear, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [appear]);
  // no buttons: OK; a prompt's buttons without text: Cancel and OK (as iOS names them)
  const buttons: Button[] = (item.buttons || [{ text: t('ok') }]).map((b, i, all) => ({ ...b, text: b.text ?? (item.prompt && all.length === 2 && i === 0 ? t('cancel') : t('ok')) }));
  // two buttons sit side by side with Cancel at the start; more are stacked with Cancel last (UIAlertController)
  const cancelAt = buttons.findIndex((b) => b.style === 'cancel');
  const ordered = cancelAt < 0 ? buttons : buttons.length === 2 ? [buttons[cancelAt], ...buttons.filter((_, i) => i !== cancelAt)] : [...buttons.filter((_, i) => i !== cancelAt), buttons[cancelAt]];
  const row = ordered.length === 2;
  const press = (b: Button) => {
    pop();
    b.onPress?.(item.prompt ? value : undefined);
  };
  // the keyboard: Escape is Cancel, Enter the main button
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && cancelAt >= 0) press(buttons[cancelAt]);
      else if (e.key === 'Enter') press(ordered.find((b) => b.isPreferred) || ordered.filter((b) => b.style !== 'cancel').pop() || ordered[0]);
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  });
  return (
    <View style={styles.backdrop}>
      <Animated.View
        role="alertdialog"
        aria-modal
        aria-label={item.title}
        style={[styles.alert, { backgroundColor: c.panel, opacity: appear, transform: [{ scale: appear.interpolate({ inputRange: [0, 1], outputRange: [1.12, 1] }) }] }]}>
        <View style={styles.alertBody}>
          {!!item.title && <Text style={[styles.title, { color: c.text }]}>{item.title}</Text>}
          {!!item.message && <Text style={[styles.message, { color: c.text }]}>{item.message}</Text>}
          {item.prompt && (
            <TextInput
              autoFocus
              value={value}
              onChangeText={setValue}
              secureTextEntry={item.prompt.secure}
              style={[styles.field, { backgroundColor: c.field, borderColor: c.line, color: c.text }]}
            />
          )}
        </View>
        <View style={[row && styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
          {ordered.map((b, i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              onPress={() => press(b)}
              style={({ pressed }) => [
                styles.button,
                row && styles.flex,
                i > 0 && (row ? { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: c.line } : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }),
                pressed && { backgroundColor: c.pressed },
              ]}>
              <Text numberOfLines={1} style={[styles.buttonText, { color: b.style === 'destructive' ? c.red : c.blue }, (b.style === 'cancel' || b.isPreferred) && styles.bold]}>
                {b.text}
              </Text>
            </Pressable>
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

function Sheet({ item }: { item: Extract<Item, { kind: 'sheet' }> }) {
  const c = ios(useTheme().dark);
  const insets = useSafeAreaInsets();
  const [rise] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(rise, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [rise]);
  const pick = (i: number) => {
    pop();
    item.onPick(i);
  };
  const acts = item.options.map((text, i) => ({ text, i })).filter((o) => o.i !== item.cancel);
  // a tap outside is Cancel, as on iOS
  const outside = () => (item.cancel != null ? pick(item.cancel) : pop());
  return (
    <Pressable style={[styles.backdrop, styles.sheetPlace, { paddingBottom: Math.max(insets.bottom, 8) }]} onPress={outside} accessibilityLabel={item.cancel != null ? item.options[item.cancel] : undefined}>
      <Animated.View style={[styles.sheet, { transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [320, 0] }) }] }]}>
        <Pressable role="menu" style={[styles.group, { backgroundColor: c.panel }]}>
          {!!item.title && (
            <View style={[styles.sheetTitle, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }]}>
              <Text style={[styles.sheetTitleText, { color: c.muted }]}>{item.title}</Text>
            </View>
          )}
          {acts.map((o, k) => (
            <Pressable
              key={o.i}
              role="menuitem"
              onPress={() => pick(o.i)}
              style={({ pressed }) => [styles.option, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }, pressed && { backgroundColor: c.pressed }]}>
              <Text numberOfLines={1} style={[styles.optionText, { color: item.destructive.includes(o.i) ? c.red : c.blue }]}>
                {o.text}
              </Text>
            </Pressable>
          ))}
        </Pressable>
        {item.cancel != null && (
          <Pressable
            accessibilityRole="button"
            onPress={() => pick(item.cancel!)}
            style={({ pressed }) => [styles.group, styles.option, styles.cancelGap, { backgroundColor: pressed ? c.panel : c.solid }]}>
            <Text style={[styles.optionText, styles.bold, { color: c.blue }]}>{item.options[item.cancel]}</Text>
          </Pressable>
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.2)', alignItems: 'center', justifyContent: 'center', padding: 24, outlineStyle: 'solid', outlineWidth: 0 },
  alert: { width: 270, maxWidth: '100%', borderRadius: 14, overflow: 'hidden' },
  alertBody: { paddingHorizontal: 16, paddingTop: 19, paddingBottom: 18, gap: 3 },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '600', textAlign: 'center' },
  message: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
  field: { marginTop: 14, height: 30, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, paddingHorizontal: 7, fontSize: 14 },
  row: { flexDirection: 'row' },
  flex: { flex: 1 },
  // (no browser focus ring: an iPhone alert has none; the keyboard still works, Enter and Escape above)
  button: { height: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, outlineStyle: 'solid', outlineWidth: 0 },
  buttonText: { fontSize: 17 },
  bold: { fontWeight: '600' },
  sheetPlace: { justifyContent: 'flex-end', paddingHorizontal: 8, paddingTop: 40 },
  sheet: { width: '100%', maxWidth: 500 },
  group: { borderRadius: 14, overflow: 'hidden', outlineStyle: 'solid', outlineWidth: 0 },
  sheetTitle: { paddingHorizontal: 16, paddingVertical: 14, alignItems: 'center' },
  sheetTitleText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  option: { height: 57, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, outlineStyle: 'solid', outlineWidth: 0 },
  optionText: { fontSize: 20 },
  cancelGap: { marginTop: 8 },
});
