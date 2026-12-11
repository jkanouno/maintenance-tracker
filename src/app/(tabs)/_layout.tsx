import { router, Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { useApp } from '@/data/store';
import { colors, fonts } from '@/theme';

// Three labelled tabs, as in the prototype. "Scan" opens the full-screen camera
// instead of showing a tab of its own.
export default function TabsLayout() {
  const { textScale } = useApp();

  const icon = (name: IconName) =>
    function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
      return <Icon name={name} size={26} color={color} strokeWidth={focused ? 2.4 : 2} />;
    };

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: Math.round(14 * textScale) },
        tabBarStyle: { backgroundColor: colors.surface, borderTopWidth: 2, borderTopColor: colors.border, minHeight: 72 },
        tabBarItemStyle: { paddingVertical: 6 },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home') }} />
      <Tabs.Screen
        name="scan-tab"
        options={{ title: 'Scan', tabBarIcon: icon('camera'), tabBarAccessibilityLabel: 'Scan an invoice' }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            router.push('/scan');
          },
        }}
      />
      <Tabs.Screen name="documents" options={{ title: 'Documents', tabBarIcon: icon('document') }} />
    </Tabs>
  );
}
