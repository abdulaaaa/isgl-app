import { Canvas, interpolateColors, LinearGradient, Rect, vec } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import {
  cancelAnimation,
  Easing,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import type { SkyState } from '../../domain/sky';
import { motion, type Palette, type SkyPhase } from '../theme';
import { Clouds } from './Clouds';
import { moonPosition, sunPosition } from './geometry';
import { Horizon } from './Horizon';
import { Moon } from './Moon';
import { Stars } from './Stars';
import { Sun } from './Sun';

/** Length of the shared clock loop. Star cycles are whole numbers per loop. */
export const SKY_CLOCK_MS = 120_000;

const STAR_LEVEL: Record<SkyPhase, number> = {
  preDawn: 0.9,
  fajrTwilight: 0.4,
  sunrise: 0,
  morning: 0,
  midday: 0,
  afternoon: 0,
  goldenHour: 0,
  sunset: 0,
  eveningTwilight: 0.3,
  night: 1,
  lastThird: 1,
};

const CLOUD_LEVEL: Record<SkyPhase, number> = {
  preDawn: 0,
  fajrTwilight: 0,
  sunrise: 0.7,
  morning: 1,
  midday: 1,
  afternoon: 1,
  goldenHour: 0.8,
  sunset: 0.6,
  eveningTwilight: 0,
  night: 0,
  lastThird: 0,
};

type Props = {
  state: SkyState;
  palette: Palette;
  width: number;
  height: number;
  reducedMotion?: boolean;
};

export function Sky({ state, palette, width, height, reducedMotion }: Props) {
  const systemReduced = useReducedMotion();
  const still = reducedMotion ?? systemReduced;

  // Shared clock drives star twinkle and cloud drift without React re-renders.
  const clock = useSharedValue(0);
  const fade = useSharedValue(1);
  const [colors, setColors] = useState({ from: palette, to: palette });

  if (colors.to !== palette) setColors({ from: colors.to, to: palette });

  useEffect(() => {
    if (colors.from === colors.to) return;
    if (still) {
      fade.value = 1;
      return;
    }
    fade.value = 0;
    fade.value = withTiming(1, { duration: motion.duration.sky });
  }, [colors, still, fade]);

  useEffect(() => {
    if (still) {
      cancelAnimation(clock);
      return;
    }
    const start = () => {
      clock.value = 0;
      clock.value = withRepeat(
        withTiming(1, { duration: SKY_CLOCK_MS, easing: Easing.linear }),
        -1,
        false,
      );
    };
    // 'unknown' happens briefly at cold start; only an explicit background/inactive pauses.
    const initial = AppState.currentState;
    if (initial !== 'background' && initial !== 'inactive') start();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') start();
      else cancelAnimation(clock);
    });
    return () => {
      sub.remove();
      cancelAnimation(clock);
    };
  }, [still, clock]);

  const gradient = useDerivedValue(() => [
    interpolateColors(fade.value, [0, 1], [colors.from.skyTop, colors.to.skyTop]),
    interpolateColors(fade.value, [0, 1], [colors.from.skyBottom, colors.to.skyBottom]),
  ]);

  const { sun, moon, phase } = state;
  const radius = Math.min(width, height) * 0.24;
  const sunPos = sunPosition(sun.dayProgress, sun.altitudeDeg, width, height);
  const moonPos = moonPosition(moon.altitudeDeg, width, height);
  const showMoon = moon.aboveHorizon && !sun.aboveHorizon;

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { width, height }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Canvas style={{ width, height }} accessibilityElementsHidden>
        <Rect x={0} y={0} width={width} height={height}>
          <LinearGradient start={vec(0, 0)} end={vec(0, height)} colors={gradient} />
        </Rect>
        <Stars
          width={width}
          height={height}
          level={STAR_LEVEL[phase]}
          color={palette.star}
          clock={clock}
        />
        <Clouds
          width={width}
          height={height}
          level={CLOUD_LEVEL[phase]}
          color={palette.background}
          clock={clock}
        />
        {sun.aboveHorizon ? (
          <Sun x={sunPos.x} y={sunPos.y} radius={radius} color={palette.sun} />
        ) : null}
        {showMoon ? (
          <Moon
            x={moonPos.x}
            y={moonPos.y}
            radius={radius * 0.32}
            illumination={moon.illumination}
            waxing={moon.waxing}
            color={palette.moon}
          />
        ) : null}
        <Horizon
          width={width}
          height={height}
          background={palette.background}
          silhouette={palette.ink}
          line={palette.ink}
        />
      </Canvas>
    </View>
  );
}
