// The tab bar with the mini player above it. Expo Router bundles React Navigation's own BottomTabBar but does not
// re-export it, so it is taken from there (the version is fixed by the Expo SDK; TypeScript checks it on upgrades).
import { BottomTabBar, type BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import { View } from 'react-native';

import { MiniPlayer } from './MiniPlayer';

export function TabBarWithPlayer(props: BottomTabBarProps) {
  return (
    <View>
      <MiniPlayer />
      <BottomTabBar {...props} />
    </View>
  );
}
