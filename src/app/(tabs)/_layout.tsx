import { Tabs } from 'expo-router';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSkyState } from '../../hooks/useSkyState';
import { useWeather } from '../../hooks/useWeather';
import { SkyBackdrop } from '../../ui/sky/SkyBackdrop';
import { FocusedOnly } from '../../ui/FocusedOnly';
import { TABS, tabBarIcon, tabBarScreenOptions } from '../../ui/tabs';
import { useTheme } from '../../ui/theme';

// Expo Router 58 only shows tabs that are declared here.
export default function TabsLayout() {
  const { palette, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const sky = useSkyState();
  const weather = useWeather();
  return (
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      {/* One living sky behind every tab, so all of them share the same weather, sun and moon. */}
      <SkyBackdrop sky={sky} weather={weather} palette={palette} width={width} height={height} />
      <Tabs
        screenLayout={({ children }) => <FocusedOnly>{children}</FocusedOnly>}
        screenOptions={{
          ...tabBarScreenOptions(palette, tokens, insets.bottom, width),
          sceneStyle: { backgroundColor: 'transparent' },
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
    </View>
  );
}
