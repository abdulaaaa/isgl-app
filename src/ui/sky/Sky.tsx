import { Canvas, interpolateColors, LinearGradient, Rect, vec } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import {
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import type { SkyState } from '../../domain/sky';
import { motion, type Palette, type SkyPhase } from '../theme';
import { Clouds } from './Clouds';
import { moonPosition, stepClock, sunPosition } from './geometry';
import { Horizon } from './Horizon';
import { Moon } from './Moon';
import { Stars } from './Stars';
import { Sun } from './Sun';

/** Length of the shared clock loop. Twinkle cycles are whole numbers per loop. */
export const SKY_CLOCK_MS = 120_000;
/** The clock is written at most every 50 ms (about 20 fps). */
export const SKY_TICK_MS = 50;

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

type Look = { palette: Palette; stars: number; clouds: number; sun: number; moon: number };

const sameLook = (a: Look, b: Look) =>
  a.palette === b.palette &&
  a.stars === b.stars &&
  a.clouds === b.clouds &&
  a.sun === b.sun &&
  a.moon === b.moon;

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
  const { sun, moon, phase } = state;
  const showMoon = moon.aboveHorizon && !sun.aboveHorizon;

  // One transition progress (0 = previous look, 1 = current) drives every layer.
  const fade = useSharedValue(1);
  const look: Look = {
    palette,
    stars: STAR_LEVEL[phase],
    clouds: CLOUD_LEVEL[phase],
    sun: sun.aboveHorizon ? 1 : 0,
    moon: showMoon ? 1 : 0,
  };
  const [pair, setPair] = useState({ from: look, to: look });
  if (!sameLook(pair.to, look)) setPair({ from: pair.to, to: look });
  const { from, to } = pair;

  useEffect(() => {
    if (from === to) return;
    if (still) {
      fade.value = 1;
      return;
    }
    fade.value = 0;
    fade.value = withTiming(1, { duration: motion.duration.sky });
  }, [from, to, still, fade]);

  // Shared clock for twinkle and cloud drift, written at most ~20 times a second.
  const clock = useSharedValue(0);
  const elapsed = useSharedValue(0);
  const sinceWrite = useSharedValue(0);
  const frame = useFrameCallback((info) => {
    'worklet';
    const step = stepClock(
      { elapsed: elapsed.value, sinceWrite: sinceWrite.value },
      info.timeSincePreviousFrame ?? 0,
      SKY_TICK_MS,
      SKY_CLOCK_MS,
    );
    elapsed.value = step.elapsed;
    sinceWrite.value = step.sinceWrite;
    if (step.write) clock.value = step.value;
  }, false);

  useEffect(() => {
    if (still) {
      frame.setActive(false);
      return;
    }
    // 'unknown' happens briefly at cold start; only an explicit background/inactive pauses.
    const initial = AppState.currentState;
    frame.setActive(initial !== 'background' && initial !== 'inactive');
    const sub = AppState.addEventListener('change', (next) => frame.setActive(next === 'active'));
    return () => {
      sub.remove();
      frame.setActive(false);
    };
  }, [still, frame]);

  const gradient = useDerivedValue(() => [
    interpolateColors(fade.value, [0, 1], [from.palette.skyTop, to.palette.skyTop]),
    interpolateColors(fade.value, [0, 1], [from.palette.skyBottom, to.palette.skyBottom]),
  ]);

  const radius = Math.min(width, height) * 0.24;
  const sunPos = sunPosition(sun.dayProgress, sun.altitudeDeg, width, height);
  const moonPos = moonPosition(moon.altitudeDeg, width, height);
  const pairOf = (pick: (p: Palette) => string) => ({
    from: pick(from.palette),
    to: pick(to.palette),
  });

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
          fade={fade}
          level={{ from: from.stars, to: to.stars }}
          color={pairOf((p) => p.star)}
          clock={clock}
        />
        <Clouds
          width={width}
          height={height}
          fade={fade}
          level={{ from: from.clouds, to: to.clouds }}
          color={pairOf((p) => p.background)}
          clock={clock}
        />
        {from.sun || to.sun ? (
          <Sun
            x={sunPos.x}
            y={sunPos.y}
            radius={radius}
            fade={fade}
            visible={{ from: from.sun, to: to.sun }}
            color={pairOf((p) => p.sun)}
          />
        ) : null}
        {from.moon || to.moon ? (
          <Moon
            x={moonPos.x}
            y={moonPos.y}
            radius={radius * 0.32}
            illumination={moon.illumination}
            waxing={moon.waxing}
            fade={fade}
            visible={{ from: from.moon, to: to.moon }}
            color={pairOf((p) => p.moon)}
          />
        ) : null}
        <Horizon
          width={width}
          height={height}
          fade={fade}
          background={pairOf((p) => p.background)}
          silhouette={pairOf((p) => p.ink)}
          line={pairOf((p) => p.ink)}
        />
      </Canvas>
    </View>
  );
}
