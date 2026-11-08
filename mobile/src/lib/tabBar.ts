// The floating tab bar's size and place (components/TabBar.tsx): a rounded glass bar that floats above the bottom of
// the screen, with the mini player floating just above it while something plays (in full, or made small: a bubble at
// the start side; closed: nothing). The tab screens' content goes behind it, so each tab leaves this much room at its
// foot (useTabBarSpace), and the Ask button sits above it (useFabBottom).
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePlayer, type MiniMode } from './player';
import type { Palette } from './theme';

/** The bar itself (compact, yet room for each tab's padding, icon and a whole label: 10 + 28 + 17), the mini player, the gaps. */
export const BAR_HEIGHT = 57;
export const MINI_HEIGHT = 64;
export const BUBBLE_HEIGHT = 50;
export const GAP = 8;
/** The round Ask button (components/AskFab.tsx) over every tab but Ask. */
export const ASK_BUTTON = 54;
const SIDE = 14;
const MAX_WIDTH = 620; // on tablets: a bar of this width, centred

/** A theme colour (#rrggbb) let through: alpha 0 clear, 1 solid. */
export const seeThrough = (hex: string, alpha: number) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
};

/** The bar's own look on every tab: a light tint of the card colour over the floating glass, so the page shows through. */
export const tabBarStyle = (c: Palette) => ({ backgroundColor: seeThrough(c.card, 0.35), borderTopWidth: 0, height: BAR_HEIGHT - 1, paddingTop: 0, paddingBottom: 0 });

/** Where the floating bar is: its distance from the bottom of the screen and from each side. */
export function useTabBarPlace() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // just above the home indicator (or a little off the edge where there is none)
  const bottom = Math.max(insets.bottom - 8, 12);
  const side = Math.max(SIDE + Math.max(insets.left, insets.right), (width - MAX_WIDTH) / 2);
  return { bottom, side };
}

/** How the mini player shows now: 'full', 'small', or 'none' (nothing playing, or closed). */
export function useMiniMode(): MiniMode | 'none' {
  return usePlayer((s) => (s.album && s.queue[s.index] && s.mini !== 'hidden' ? s.mini : 'none'));
}
const miniRoom = (mode: MiniMode | 'none') => (mode === 'full' ? MINI_HEIGHT + GAP : mode === 'small' ? BUBBLE_HEIGHT + GAP : 0);

/**
 * The room a tab's content leaves at its foot, so its last lines can scroll up above the bar (and the mini player);
 * askButton: and above the Ask button too, so it never sits over the last row's arrow or button (every tab but Ask).
 */
export function useTabBarSpace(askButton = false): number {
  const { bottom } = useTabBarPlace();
  return bottom + BAR_HEIGHT + miniRoom(useMiniMode()) + 16 + (askButton ? ASK_BUTTON + GAP : 0);
}

/** The Ask button's height on a tab: over the bar and the full mini player (the small one sits at the other side). */
export function useFabBottom(): number {
  const { bottom } = useTabBarPlace();
  const mode = useMiniMode();
  return bottom + BAR_HEIGHT + (mode === 'full' ? MINI_HEIGHT + GAP : 0) + 16;
}
