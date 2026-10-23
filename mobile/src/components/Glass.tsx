// Floating glass for the tab bar and the mini player: Apple's Liquid Glass on iOS 26 and later, a blur of what is
// behind on older iPhones and iPads (and the web), and a frosted, see-through layer on Android (a real blur there would
// need every screen wrapped for it). A fine light edge and a soft shadow make it float.
import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '../lib/hooks';

// checked once: iOS 26's glass, where the system has it
const LIQUID =
  Platform.OS === 'ios' &&
  (() => {
    try {
      return isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
    } catch {
      return false;
    }
  })();

/** A rounded piece of glass floating over the page, holding `children`. */
export function GlassPanel({ radius, style, children }: { radius: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const c = useTheme();
  const android = Platform.OS === 'android';
  const edge = c.dark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.75)';
  return (
    <View
      style={[
        { borderRadius: radius },
        // (Android draws a shadow from the rounded view itself, so the frosted colour sits there)
        android
          ? { elevation: 10, backgroundColor: c.dark ? 'rgba(34,27,20,0.92)' : 'rgba(255,251,243,0.92)' }
          : { shadowColor: '#000', shadowOpacity: c.dark ? 0.45 : 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
        style,
      ]}>
      <View style={[styles.clip, { borderRadius: radius, borderColor: edge }]}>
        {LIQUID ? (
          <GlassView style={StyleSheet.absoluteFill} glassEffectStyle="regular" colorScheme={c.dark ? 'dark' : 'light'} />
        ) : android ? null : (
          <>
            <BlurView style={StyleSheet.absoluteFill} intensity={70} tint={c.dark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: c.dark ? 'rgba(24,19,14,0.35)' : 'rgba(255,250,240,0.45)' }]} />
          </>
        )}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
});
