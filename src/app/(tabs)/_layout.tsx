import { Tabs, usePathname } from 'expo-router';
import { useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSkyState } from '../../hooks/useSkyState';
import { useWeather } from '../../hooks/useWeather';
import type { MoonGap } from '../../ui/sky/geometry';
import { MoonGapContext } from '../../ui/sky/moonGap';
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
  // Today leaves room for the moon; the other tabs are text from top to bottom.
  const quiet = usePathname() !== '/';
  const [gap, setGap] = useState<MoonGap | null>(null);
  const scroll = useSharedValue(0);
  const link = useMemo(() => ({ setGap, scroll }), [scroll]);
  return (
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      {/* One living sky behind every tab, so all of them share the same weather, sun and moon. */}
      <SkyBackdrop
        sky={sky}
        weather={weather}
        palette={palette}
        width={width}
        height={height}
        quiet={quiet}
        gap={gap}
        scroll={scroll}
      />
      <MoonGapContext.Provider value={link}>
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
      </MoonGapContext.Provider>
    </View>
  );
}
