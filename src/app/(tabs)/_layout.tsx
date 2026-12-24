import { Tabs } from 'expo-router';
import { View } from 'react-native';

import { fontFamily, useTheme } from '../../ui/theme';

const TABS = [
  { name: 'index', title: 'Today' },
  { name: 'month', title: 'Month' },
  { name: 'calendar', title: 'Calendar' },
  { name: 'settings', title: 'Settings' },
] as const;

// Expo Router 58 only shows tabs that are declared here.
export default function TabsLayout() {
  const { palette, tokens } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.inkMuted,
        tabBarStyle: {
          backgroundColor: palette.background,
          borderTopColor: palette.hairline,
          borderTopWidth: tokens.hairline,
          elevation: 0,
        },
        // On phones the label sits under the icon. The default 28 px icon slot (our "icon" is a
        // 3 px bar) and the theme's 24 px line height left the label 10 px, clipping it.
        tabBarIconStyle: { height: 12 },
        tabBarLabelStyle: { fontFamily: fontFamily.semibold, fontSize: 12, lineHeight: 16 },
        // No icon font is installed: a short bar above the label marks the active tab.
        tabBarIcon: ({ focused, color }) => (
          <View
            style={{
              width: 20,
              height: 3,
              borderRadius: 2,
              backgroundColor: focused ? color : 'transparent',
            }}
          />
        ),
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{ title: t.title, tabBarAccessibilityLabel: t.title }}
        />
      ))}
    </Tabs>
  );
}
