import { Tabs } from 'expo-router';

import { Icon } from '@/components/Icon';
import { TabBarWithPlayer } from '@/components/TabBar';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { tabBarStyle } from '@/lib/tabBar';
import { useApp } from '@/lib/store';

// Today opens first, whichever end of the tab bar it sits at
export const unstable_settings = { initialRouteName: 'index' };

export default function TabLayout() {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const uiFontScale = useApp((s) => Math.min(1.5, Math.max(0.9, s.prefs.uiFontScale || 1.15)));
  const screens = [
    <Tabs.Screen key="index" name="index" options={{ title: t('today'), headerShown: false, tabBarIcon: ({ color }) => <Icon name="home" color={color} size={21} /> }} />,
    <Tabs.Screen key="bible" name="bible" options={{ title: t('bibleTab'), headerShown: false, tabBarIcon: ({ color }) => <Icon name="book" color={color} size={21} /> }} />,
    <Tabs.Screen key="listen" name="listen" options={{ title: t('listenTab'), headerShown: false, tabBarIcon: ({ color }) => <Icon name="listen" color={color} size={21} /> }} />,
    <Tabs.Screen key="ask" name="ask" options={{ title: t('ask'), headerShown: false, tabBarIcon: ({ color }) => <Icon name="ask" color={color} size={21} /> }} />,
    <Tabs.Screen key="church" name="church" options={{ title: t('chTab'), headerShown: false, tabBarIcon: ({ color }) => <Icon name="church" color={color} size={21} /> }} />,
    <Tabs.Screen key="more" name="more" options={{ title: t('more'), tabBarIcon: ({ color }) => <Icon name="more" color={color} size={21} /> }} />,
  ];
  return (
    <Tabs
      tabBar={(props) => <TabBarWithPlayer {...props} />}
      screenOptions={{
        tabBarActiveTintColor: c.tint,
        tabBarInactiveTintColor: c.muted,
        // the same look on every tab (the Bible tab sets it again when it leaves read mode)
        tabBarStyle: tabBarStyle(c),
        // (room under the labels for Arabic letters' tails, which the rounded glass would otherwise cut)
        tabBarLabelStyle: { fontSize: 10.5 * uiFontScale, lineHeight: 17 * uiFontScale, fontWeight: '600' },
        headerStyle: { backgroundColor: c.bg },
        headerTitleStyle: { color: c.text },
        headerTitleAlign: rtl ? 'center' : 'left',
        headerShadowVisible: false,
      }}>
      {/* Arabic reads from the right: Today sits at the right end */}
      {rtl ? screens.reverse() : screens}
    </Tabs>
  );
}
