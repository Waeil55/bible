// The tab bar: a rounded piece of glass floating above the bottom of the screen (components/Glass.tsx), with the mini
// player floating just above it while something plays: in full, or made small (a bubble at the start side, away from
// the Ask button), or closed. The pages go on behind it (lib/tabBar.ts says how much room they leave at their foot).
// Expo Router bundles React Navigation's own BottomTabBar but does not re-export it, so it is taken from there (the
// version is fixed by the Expo SDK; TypeScript checks it on upgrades).
import { BottomTabBar, type BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import { StyleSheet, View } from 'react-native';

import { useLang } from '../lib/hooks';
import { useKeyboardShown } from '../lib/keyboard';
import { BAR_HEIGHT, BUBBLE_HEIGHT, GAP, useMiniMode, useTabBarPlace } from '../lib/tabBar';
import { BarsMotion } from './BarsMotion';
import { GlassPanel } from './Glass';
import { MiniBubble, MiniPlayer } from './MiniPlayer';

const NO_INSETS = { top: 0, bottom: 0, left: 0, right: 0 };

export function TabBarWithPlayer(props: BottomTabBarProps) {
  const { bottom, side } = useTabBarPlace();
  const keyboard = useKeyboardShown();
  const mini = useMiniMode();
  const rtl = useLang() === 'ar';
  // a screen that hides the tab bar (the reader's read mode) hides the mini player too; so does the keyboard
  const focused = props.state.routes[props.state.index];
  const style = focused ? props.descriptors[focused.key]?.options.tabBarStyle : undefined;
  if (keyboard || (style && typeof style === 'object' && !Array.isArray(style) && (style as { display?: string }).display === 'none')) return null;
  return (
    <BarsMotion passThrough lift={BAR_HEIGHT + bottom + 24} style={[styles.float, { bottom, left: side, right: side }]}>
      {mini === 'full' ? (
        <GlassPanel radius={20} style={{ marginBottom: GAP }}>
          <MiniPlayer floating />
        </GlassPanel>
      ) : mini === 'small' ? (
        <View pointerEvents="box-none" style={[styles.bubbleRow, { alignItems: rtl ? 'flex-end' : 'flex-start' }]}>
          <GlassPanel radius={BUBBLE_HEIGHT / 2}>
            <MiniBubble />
          </GlassPanel>
        </View>
      ) : null}
      <GlassPanel radius={BAR_HEIGHT / 2}>
        {/* (the bar's own safe-area padding is not wanted: the glass already floats above the home indicator) */}
        <BottomTabBar {...props} insets={NO_INSETS} />
      </GlassPanel>
    </BarsMotion>
  );
}

const styles = StyleSheet.create({
  float: { position: 'absolute' },
  bubbleRow: { marginBottom: GAP },
});
