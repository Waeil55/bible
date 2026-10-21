import { Tabs } from 'expo-router';

import { Icon } from '@/components/Icon';
import { useLang, useT, useTheme } from '@/lib/hooks';

// the Bible opens first, whichever end of the tab bar it sits at
export const unstable_settings = { initialRouteName: 'index' };

export default function TabLayout() {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const screens = [
    <Tabs.Screen key="index" name="index" options={{ title: t('bibleTab'), headerShown: false, tabBarIcon: ({ color }) => <Icon name="book" color={color} size={24} /> }} />,
    <Tabs.Screen key="readings" name="readings" options={{ title: t('readings'), headerShown: false, tabBarIcon: ({ color }) => <Icon name="readings" color={color} size={24} /> }} />,
    <Tabs.Screen key="agpeya" name="agpeya" options={{ title: t('agpeya'), tabBarIcon: ({ color }) => <Icon name="agpeya" color={color} size={24} /> }} />,
    <Tabs.Screen key="ask" name="ask" options={{ title: t('ask'), headerShown: false, tabBarIcon: ({ color }) => <Icon name="ask" color={color} size={24} /> }} />,
    <Tabs.Screen key="more" name="more" options={{ title: t('more'), tabBarIcon: ({ color }) => <Icon name="more" color={color} size={24} /> }} />,
  ];
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.tint,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border },
        headerStyle: { backgroundColor: c.bg },
        headerTitleStyle: { color: c.text },
        headerTitleAlign: rtl ? 'center' : 'left',
        headerShadowVisible: false,
      }}>
      {/* Arabic reads from the right: the Bible tab sits at the right end */}
      {rtl ? screens.reverse() : screens}
    </Tabs>
  );
}
