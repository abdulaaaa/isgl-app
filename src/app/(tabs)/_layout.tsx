import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TABS, tabBarIcon, tabBarScreenOptions } from '../../ui/tabs';
import { useTheme } from '../../ui/theme';

// Expo Router 58 only shows tabs that are declared here.
export default function TabsLayout() {
  const { palette, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs screenOptions={tabBarScreenOptions(palette, tokens, insets.bottom)}>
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
