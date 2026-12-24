import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import type { SkyState } from '../../domain/sky';
import type { Weather } from '../../domain/weather';
import type { Palette } from '../theme';
import { LazySky } from './LazySky';
import { applyWeatherToPalette } from './weatherLook';

/** Palette adjusted for the weather; text should be themed with this same palette. */
export function useWeatherPalette(palette: Palette, weather: Weather | null): Palette {
  return useMemo(() => applyWeatherToPalette(palette, weather), [palette, weather]);
}

const PARALLAX = 0.25;
const MAX_SHIFT = 120;
const FADE_OVER = 400;
const MIN_OPACITY = 0.75;

/** Parallax offset and opacity for a scroll position (pure, shared with the worklet). */
export function backdropStyleFor(scrollY: number) {
  'worklet';
  const y = Math.max(0, scrollY);
  return {
    translateY: -Math.min(MAX_SHIFT, y * PARALLAX),
    opacity: 1 - (1 - MIN_OPACITY) * Math.min(1, y / FADE_OVER),
  };
}

type Props = {
  sky: SkyState;
  weather: Weather | null;
  palette: Palette;
  width: number;
  height: number;
  scrollY?: SharedValue<number>;
};

export function SkyBackdrop({ sky, weather, palette, width, height, scrollY }: Props) {
  const themed = useWeatherPalette(palette, weather);
  const style = useAnimatedStyle(() => {
    const s = backdropStyleFor(scrollY ? scrollY.value : 0);
    return { opacity: s.opacity, transform: [{ translateY: s.translateY }] };
  });
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { width, height }, style]}
    >
      <LazySky state={sky} palette={themed} width={width} height={height} weather={weather} />
    </Animated.View>
  );
}
