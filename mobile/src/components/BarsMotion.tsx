// A floating bar's way in and out while the Bible is read (lib/bars.ts says when). The motion lives exactly as long as
// the view it moves: React Native stops a value's animation when the last view using it goes, and a bar that comes back
// later would stay half way, or invisible.
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Platform, type StyleProp, type ViewStyle } from 'react-native';

import { useBarsAway } from '../lib/bars';

/** lift: how far down the view goes (without it, it shrinks away); passThrough: touches between its children reach the page. */
export function BarsMotion({ style, lift, passThrough, children }: { style?: StyleProp<ViewStyle>; lift?: number; passThrough?: boolean; children: ReactNode }) {
  const away = useBarsAway();
  const [motion] = useState(() => new Animated.Value(away ? 0 : 1));
  useEffect(() => {
    Animated.timing(motion, { toValue: away ? 0 : 1, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [away, motion]);
  const move = lift ? { translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [lift, 0] }) } : { scale: motion };
  return (
    <Animated.View pointerEvents={away ? 'none' : passThrough ? 'box-none' : 'auto'} style={[style, { opacity: motion, transform: [move] }]}>
      {children}
    </Animated.View>
  );
}
