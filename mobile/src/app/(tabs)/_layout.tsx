import { Tabs } from 'expo-router';

import { Icon } from '@/components/Icon';
import { TabBarWithPlayer } from '@/components/TabBar';
import { useLang, useT, useTheme } from '@/lib/hooks';

// Today opens first, whichever end of the tab bar it sits at
export const unstable_settings = { initialRouteName: 'index' };

export default function TabLayout() {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const screens = [
    <Tabs.Screen key="index" name="index" options={{ title: t('today'), headerShown: false, tabBarIcon: ({ color }) => <Icon name="home" color={color} size={24} /> }} />,
    <Tabs.Screen key="bible" name="bible" options={{ title: t('bibleTab'), headerShown: false, tabBarIcon: ({ color }) => <Icon name="book" color={color} size={24} /> }} />,
    <Tabs.Screen key="listen" name="listen" options={{ title: t('listenTab'), headerShown: false, tabBarIcon: ({ color }) => <Icon name="listen" color={color} size={24} /> }} />,
    <Tabs.Screen key="ask" name="ask" options={{ title: t('ask'), headerShown: false, tabBarIcon: ({ color }) => <Icon name="ask" color={color} size={24} /> }} />,
    <Tabs.Screen key="more" name="more" options={{ title: t('more'), tabBarIcon: ({ color }) => <Icon name="more" color={color} size={24} /> }} />,
    // reached from Today and More, not from the tab bar
    <Tabs.Screen key="readings" name="readings" options={{ href: null, title: t('readings'), headerShown: false }} />,
    <Tabs.Screen key="agpeya" name="agpeya" options={{ href: null, title: t('agpeya') }} />,
  ];
  return (
    <Tabs
      tabBar={(props) => <TabBarWithPlayer {...props} />}
      screenOptions={{
        tabBarActiveTintColor: c.tint,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border },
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
