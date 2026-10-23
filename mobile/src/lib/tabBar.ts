// The floating tab bar's size and place (components/TabBar.tsx): a rounded glass bar that floats above the bottom of
// the screen, with the mini player floating just above it while something plays. The tab screens' content goes
// behind it, so each tab leaves this much room at its foot (useTabBarSpace), and the Ask button sits above it.
import { useWindowDimensions } from 'react-native';

import type { Palette } from './theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePlayer } from './player';

/** The bar itself (tall enough for the icons and whole labels, Arabic letters' tails too), the mini player, the gaps. */
export const BAR_HEIGHT = 71;
export const MINI_HEIGHT = 58;
export const GAP = 8;
const SIDE = 14;
const MAX_WIDTH = 620; // on tablets: a bar of this width, centred

/** A theme colour (#rrggbb) let through: alpha 0 clear, 1 solid. */
export const seeThrough = (hex: string, alpha: number) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
};

/** The bar's own look on every tab: a light tint of the card colour over the floating glass, so the page shows through. */
export const tabBarStyle = (c: Palette) => ({ backgroundColor: seeThrough(c.card, 0.35), borderTopWidth: 0, height: BAR_HEIGHT - 1, paddingTop: 6, paddingBottom: 10 });

/** Where the floating bar is: its distance from the bottom of the screen and from each side. */
export function useTabBarPlace() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // just above the home indicator (or a little off the edge where there is none)
  const bottom = Math.max(insets.bottom - 8, 12);
  const side = Math.max(SIDE + Math.max(insets.left, insets.right), (width - MAX_WIDTH) / 2);
  return { bottom, side };
}

/** The room a tab's content leaves at its foot, so its last lines can scroll up above the bar (and the mini player). */
export function useTabBarSpace(): number {
  const { bottom } = useTabBarPlace();
  const playing = usePlayer((s) => Boolean(s.album && s.queue[s.index]));
  return bottom + BAR_HEIGHT + (playing ? MINI_HEIGHT + GAP : 0) + 16;
}
