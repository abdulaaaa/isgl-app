import { Tabs } from 'expo-router';

import { TAB_ICON_SLOT, TABS, tabBarIcon } from '../../ui/tabs';
import { fontFamily, useTheme } from '../../ui/theme';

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
        // The theme's 24 px line height and the default icon slot would clip the label on phones.
        tabBarIconStyle: { height: TAB_ICON_SLOT },
        tabBarLabelStyle: { fontFamily: fontFamily.semibold, fontSize: 12, lineHeight: 16 },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarAccessibilityLabel: t.title,
            tabBarIcon: tabBarIcon(t.icon),
          }}
        />
      ))}
    </Tabs>
  );
}
