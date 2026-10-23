// The Ask button on every page: opens the Bible Helper over the page, knowing what is open there (lib/page.ts).
// Not shown where it would be in the way or makes no sense (the helper itself, the player, sheets and forms).
import { router, usePathname } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLang, useT, useTheme } from '../lib/hooks';
import { pinPage } from '../lib/page';
import { useTabBarSpace } from '../lib/tabBar';
import { Icon } from './Icon';

const HIDDEN = ['/ask', '/helper', '/player', '/share', '/login', '/versions', '/books', '/chats', '/settings', '/profile', '/about', '/privacy', '/offline'];
// the tab screens: the button sits above the floating tab bar (and the mini player when something is playing)
const TABS = ['/', '/bible', '/listen', '/more'];

export function AskFab() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const tabSpace = useTabBarSpace();
  if (HIDDEN.some((p) => pathname === p || pathname.startsWith(p + '/'))) return null;
  const tab = TABS.includes(pathname);
  const bottom = tab ? tabSpace : insets.bottom + 16;
  return (
    <Pressable
      onPress={() => {
        pinPage();
        router.push('/helper');
      }}
      accessibilityRole="button"
      accessibilityLabel={t('askAboutPage')}
      style={({ pressed }) => [styles.fab, rtl ? { left: 16 } : { right: 16 }, { bottom, backgroundColor: c.tint, opacity: pressed ? 0.8 : 1 }]}>
      <Icon name="sparkles" color={c.dark ? '#18130e' : '#fff'} size={24} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
