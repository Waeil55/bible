// On the pages made to be read (a pastor's explanation, a chapter of a church book, the day's readings and saints, a
// dictionary entry), two small buttons above the Ask button: Share, the whole page to any app or Copy (the system's share
// sheet has both), and Listen, the page read aloud in the app's one player (lib/readAloud.ts): it goes on (in the mini
// player) when the reader moves to another page; on its page this button pauses it and goes on with it.
import { usePathname } from 'expo-router';
import { Pressable, Share, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLang, useT, useTheme } from '../lib/hooks';
import { useWholePage } from '../lib/page';
import { readAloud, toggleReading, useReading, useReadingOn } from '../lib/readAloud';
import { ASK_BUTTON } from '../lib/tabBar';
import { Icon } from './Icon';

// the pages read aloud: an explanation of a chapter or a verse, a church book's chapter, the readings, a dictionary word
const READABLE = [/^\/explain\//, /^\/verse\//, /^\/library\/[^/]+\/[^/]+$/, /^\/readings$/, /^\/dictionary\/[^/]+$/];
export const FAB = 46;
/** Whether the two buttons show on this page (its address, and its text as lib/page.ts has it). */
export const listenShows = (pathname: string, text: string) => READABLE.some((r) => r.test(pathname)) && text.length >= 120;

export function ListenFab() {
  const pathname = usePathname();
  const page = useWholePage();
  const reading = useReading();
  const sounding = useReadingOn();
  const insets = useSafeAreaInsets();
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const id = `page:${pathname}`;
  const text = page?.text || '';
  if (!listenShows(pathname, text)) return null;
  const mine = reading === id;
  const on = mine && sounding;
  const side = rtl ? { left: 20 } : { right: 20 };
  const above = insets.bottom + 16 + ASK_BUTTON + 12;
  const arabic = (text.match(/[؀-ۿ]/g) || []).length > (text.match(/[A-Za-z]/g) || []).length;
  return (
    <>
      <Pressable
        onPress={() => void Share.share({ message: [page?.title, text].filter(Boolean).join('\n\n'), title: page?.title }).catch(() => undefined)}
        accessibilityRole="button"
        accessibilityLabel={t('share')}
        style={({ pressed }) => [styles.fab, side, { bottom: above, backgroundColor: c.card, borderColor: c.tint, opacity: pressed ? 0.8 : 1 }]}>
        <Icon name="share" color={c.tint} size={19} />
      </Pressable>
      <Pressable
        onPress={() => (mine ? toggleReading(id) : readAloud(id, [page?.title, text].filter(Boolean).join('.\n'), arabic ? 'ar' : 'en', page?.title))}
        accessibilityRole="button"
        accessibilityLabel={on ? t('pause') : mine ? t('play') : t('listen')}
        style={({ pressed }) => [styles.fab, side, { bottom: above + FAB + 10, backgroundColor: mine ? c.tint : c.card, borderColor: c.tint, opacity: pressed ? 0.8 : 1 }]}>
        <Icon name={on ? 'pause' : mine ? 'play' : 'volume'} color={mine ? (c.dark ? '#18130e' : '#fff') : c.tint} size={20} />
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
});
