import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import type { SkyState } from '../../domain/sky';
import type { Weather } from '../../domain/weather';
import type { Palette } from '../theme';
import type { MoonGap } from './geometry';
import { LazySky } from './LazySky';
import { applyWeatherToPalette } from './weatherLook';

type Props = {
  sky: SkyState;
  weather: Weather | null;
  palette: Palette;
  width: number;
  height: number;
  /** For pages of text from top to bottom: a faint moon. */
  quiet?: boolean;
  /** The space Today leaves for the moon, and how far Today has scrolled. */
  gap?: MoonGap | null;
  scroll?: SharedValue<number>;
};

/** The living sky behind a page, tinted for the weather and hidden from screen readers. */
export function SkyBackdrop({ sky, weather, palette, width, height, quiet, gap, scroll }: Props) {
  const themed = useMemo(() => applyWeatherToPalette(palette, weather), [palette, weather]);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { width, height }]}
    >
      <LazySky
        state={sky}
        palette={themed}
        width={width}
        height={height}
        weather={weather}
        quiet={quiet}
        gap={gap}
        scroll={scroll}
      />
    </View>
  );
}
