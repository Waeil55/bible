// The tab bar with the mini player above it. Expo Router bundles React Navigation's own BottomTabBar but does not
// re-export it, so it is taken from there (the version is fixed by the Expo SDK; TypeScript checks it on upgrades).
import { BottomTabBar, type BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import { View } from 'react-native';

import { MiniPlayer } from './MiniPlayer';

export function TabBarWithPlayer(props: BottomTabBarProps) {
  // a screen that hides the tab bar (the reader's read mode) hides the mini player too
  const focused = props.state.routes[props.state.index];
  const style = focused ? props.descriptors[focused.key]?.options.tabBarStyle : undefined;
  if (style && typeof style === 'object' && !Array.isArray(style) && (style as { display?: string }).display === 'none') return null;
  return (
    <View>
      <MiniPlayer />
      <BottomTabBar {...props} />
    </View>
  );
}
