import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import type { SkyState } from '../../domain/sky';
import type { Weather } from '../../domain/weather';
import type { Palette } from '../theme';
import { LazySky } from './LazySky';
import { applyWeatherToPalette } from './weatherLook';

type Props = {
  sky: SkyState;
  weather: Weather | null;
  palette: Palette;
  width: number;
  height: number;
};

/** The living sky behind a page, tinted for the weather and hidden from screen readers. */
export function SkyBackdrop({ sky, weather, palette, width, height }: Props) {
  const themed = useMemo(() => applyWeatherToPalette(palette, weather), [palette, weather]);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { width, height }]}
    >
      <LazySky state={sky} palette={themed} width={width} height={height} weather={weather} />
    </View>
  );
}
