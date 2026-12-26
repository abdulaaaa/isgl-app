import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useSkyState } from '../hooks/useSkyState';
import { useWeather } from '../hooks/useWeather';
import { SkyBackdrop } from './sky/SkyBackdrop';
import { MAX_CONTENT_WIDTH } from './tabs';
import { useTheme } from './theme';

/** The same living sky as Today, for pages pushed over the tabs (Day, Jumu'ah). */
function OwnSky() {
  const { palette } = useTheme();
  const { width, height } = useWindowDimensions();
  const sky = useSkyState();
  const weather = useWeather();
  return (
    <SkyBackdrop
      sky={sky}
      weather={weather}
      palette={palette}
      width={width}
      height={height}
      quiet
    />
  );
}

/**
 * Page body. Tab pages sit on the shared sky drawn by the tab layout, so they are transparent.
 * Pages pushed on top of the tabs pass `sky` to draw the same sky themselves (they must be
 * opaque, or the tab underneath would show through). Wide screens get a centred column.
 */
export function ScreenBackground({
  children,
  sky = false,
}: {
  children?: ReactNode;
  sky?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: sky ? palette.background : 'transparent' }}>
      {sky ? (
        <View
          testID="screen-background"
          pointerEvents="none"
          style={{ position: 'absolute', inset: 0 }}
        >
          <OwnSky />
        </View>
      ) : null}
      <View
        testID="screen-column"
        style={{ flex: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' }}
      >
        {children}
      </View>
    </View>
  );
}
