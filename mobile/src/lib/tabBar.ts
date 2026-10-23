// The floating tab bar's size and place (components/TabBar.tsx): a rounded glass bar that floats above the bottom of
// the screen, with the mini player floating just above it while something plays. The tab screens' content goes
// behind it, so each tab leaves this much room at its foot (useTabBarSpace), and the Ask button sits above it.
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePlayer } from './player';

/** The bar itself, the mini player above it, and the gaps around them. */
export const BAR_HEIGHT = 68;
export const MINI_HEIGHT = 58;
export const GAP = 8;
const SIDE = 14;
const MAX_WIDTH = 620; // on tablets: a bar of this width, centred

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
