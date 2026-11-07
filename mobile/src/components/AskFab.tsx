// The Ask button on every page: opens the Bible Helper over the page, knowing what is open there (lib/page.ts).
// Not shown where it would be in the way or makes no sense (the helper itself, the player, sheets and forms).
import { router, usePathname, useSegments } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLang, useT, useTheme } from '../lib/hooks';
import { pinPage, useWholePage } from '../lib/page';
import { usePlayer } from '../lib/player';
import { ASK_BUTTON, GAP, useFabBottom } from '../lib/tabBar';
import { BarsMotion } from './BarsMotion';
import { Icon } from './Icon';
import { FAB, listenShows } from './ListenFab';
import { DOCKED_HEIGHT } from './MiniPlayer';

const HIDDEN = ['/', '/ask', '/helper', '/player', '/share', '/login', '/versions', '/books', '/chats', '/settings', '/profile', '/about', '/privacy', '/offline'];

const hidden = (pathname: string) => HIDDEN.some((p) => pathname === p || pathname.startsWith(p + '/'));

/**
 * The room a page (not a tab: useTabBarSpace) leaves at its foot, so its last lines and buttons scroll up clear of the
 * round buttons over it: the Ask button, and Share and Listen above it on the pages made to be read.
 */
export function useButtonsRoom(): number {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const text = useWholePage()?.text || '';
  if (hidden(pathname)) return 0;
  const ask = insets.bottom + 16 + ASK_BUTTON + GAP;
  return listenShows(pathname, text) ? ask + 4 + 2 * (FAB + 10) : ask;
}

export function AskFab() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const tabBottom = useFabBottom();
  // on every tab screen (all of app/(tabs)) the button sits above the floating tab bar, and the mini player when something plays
  const tab = (useSegments() as string[])[0] === '(tabs)';
  // the album page has the mini player docked at its foot while something is loaded: above that too
  const docked = usePlayer((s) => !!(s.album && s.queue[s.index])) && pathname.startsWith('/media/');
  if (hidden(pathname)) return null;
  const bottom = tab ? tabBottom : insets.bottom + 16 + (docked ? DOCKED_HEIGHT : 0);
  return (
    <BarsMotion style={[styles.place, rtl ? { left: 16 } : { right: 16 }, { bottom }]}>
      <Pressable
        onPress={() => {
          pinPage();
          router.push('/helper');
        }}
        accessibilityRole="button"
        accessibilityLabel={t('askAboutPage')}
        style={({ pressed }) => [styles.fab, { backgroundColor: c.tint, opacity: pressed ? 0.8 : 1 }]}>
        <Icon name="sparkles" color={c.dark ? '#18130e' : '#fff'} size={24} />
      </Pressable>
    </BarsMotion>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute' },
  fab: {
    width: ASK_BUTTON,
    height: ASK_BUTTON,
    borderRadius: ASK_BUTTON / 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
