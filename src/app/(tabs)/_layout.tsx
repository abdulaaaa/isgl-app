import { useWindowDimensions, View } from 'react-native';

import { useSkyState } from '../../hooks/useSkyState';
import { useWeather } from '../../hooks/useWeather';
import { FocusedOnly } from '../../ui/FocusedOnly';
import { SkyBackdrop } from '../../ui/sky/SkyBackdrop';
import { SwipeTabs } from '../../ui/SwipeTabs';
import { TABS } from '../../ui/tabs';
import { useTheme } from '../../ui/theme';

// Expo Router 58 only shows tabs that are declared here.
export default function TabsLayout() {
  const { palette } = useTheme();
  const { width, height } = useWindowDimensions();
  const sky = useSkyState();
  const weather = useWeather();
  return (
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      {/* One living sky behind every tab: it stays put while the pages slide over it. */}
      <SkyBackdrop sky={sky} weather={weather} palette={palette} width={width} height={height} />
      <SwipeTabs screenLayout={({ children }) => <FocusedOnly>{children}</FocusedOnly>}>
        {TABS.map((t) => (
          <SwipeTabs.Screen key={t.name} name={t.name} options={{ title: t.title }} />
        ))}
      </SwipeTabs>
    </View>
  );
}
