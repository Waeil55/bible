// The tab bar: a rounded piece of glass floating above the bottom of the screen (components/Glass.tsx), with the mini
// player floating just above it while something plays. The pages go on behind it (lib/tabBar.ts says how much room
// they leave at their foot). Expo Router bundles React Navigation's own BottomTabBar but does not re-export it, so it
// is taken from there (the version is fixed by the Expo SDK; TypeScript checks it on upgrades).
import { BottomTabBar, type BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import { StyleSheet, View } from 'react-native';

import { useKeyboardShown } from '../lib/keyboard';
import { usePlayer } from '../lib/player';
import { BAR_HEIGHT, GAP, useTabBarPlace } from '../lib/tabBar';
import { GlassPanel } from './Glass';
import { MiniPlayer } from './MiniPlayer';

const NO_INSETS = { top: 0, bottom: 0, left: 0, right: 0 };

export function TabBarWithPlayer(props: BottomTabBarProps) {
  const { bottom, side } = useTabBarPlace();
  const keyboard = useKeyboardShown();
  const playing = usePlayer((s) => Boolean(s.album && s.queue[s.index]));
  // a screen that hides the tab bar (the reader's read mode) hides the mini player too; so does the keyboard
  const focused = props.state.routes[props.state.index];
  const style = focused ? props.descriptors[focused.key]?.options.tabBarStyle : undefined;
  if (keyboard || (style && typeof style === 'object' && !Array.isArray(style) && (style as { display?: string }).display === 'none')) return null;
  return (
    <View pointerEvents="box-none" style={[styles.float, { bottom, left: side, right: side }]}>
      {playing ? (
        <GlassPanel radius={20} style={{ marginBottom: GAP }}>
          <MiniPlayer floating />
        </GlassPanel>
      ) : null}
      <GlassPanel radius={BAR_HEIGHT / 2}>
        {/* (the bar's own safe-area padding is not wanted: the glass already floats above the home indicator) */}
        <BottomTabBar {...props} insets={NO_INSETS} />
      </GlassPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  float: { position: 'absolute' },
});
