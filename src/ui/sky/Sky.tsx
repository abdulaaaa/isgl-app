import {
  Canvas,
  Group,
  interpolateColors,
  LinearGradient,
  Rect,
  vec,
} from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import {
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import type { SkyState } from '../../domain/sky';
import type { Weather } from '../../domain/weather';
import { MAX_CONTENT_WIDTH } from '../tabs';
import { motion, type Palette, type SkyPhase } from '../theme';
import { MOON_BEHIND_TEXT, placeMoon, type MoonGap, stepClock, sunPosition } from './geometry';
import { Horizon } from './Horizon';
import { Moon } from './Moon';
import { Stars } from './Stars';
import { Sun } from './Sun';
import { useBlendedNumber } from './blend';
import { CloudDeck } from './weather/CloudDeck';
import { Fog } from './weather/Fog';
import { Lightning } from './weather/Lightning';
import { Rain } from './weather/Rain';
import { Snow } from './weather/Snow';
import { lookForWeather } from './weatherLook';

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

export const MOON_THROUGH_CLOUD = 0.3;

type Look = {
  palette: Palette;
  stars: number;
  sun: number;
  moon: number;
  cover: number;
  tone: 'light' | 'grey' | 'dark';
  rain: number;
  snow: number;
  fog: number;
  lightning: number;
};

const sameLook = (a: Look, b: Look) =>
  a.palette === b.palette &&
  a.stars === b.stars &&
  a.sun === b.sun &&
  a.moon === b.moon &&
  a.cover === b.cover &&
  a.tone === b.tone &&
  a.rain === b.rain &&
  a.snow === b.snow &&
  a.fog === b.fog &&
  a.lightning === b.lightning;

const CLOUD_TONES = {
  day: { light: '#FFFFFF', grey: '#9AA3B2', dark: '#4A5163' },
  night: { light: '#8E9AB8', grey: '#4B5470', dark: '#262C40' },
} as const;
const RAIN_COLOR = { day: '#5B6B85', night: '#AFC3E6' } as const;
const SNOW_COLOR = { day: '#FFFFFF', night: '#E8EEFA' } as const;

type Props = {
  state: SkyState;
  palette: Palette;
  width: number;
  height: number;
  reducedMotion?: boolean;
  weather?: Weather | null;
  /** For pages of text from top to bottom: the moon is faint wherever text can cross it. */
  quiet?: boolean;
  /** The space Today leaves for the moon, and how far Today has scrolled. */
  gap?: MoonGap | null;
  scroll?: SharedValue<number>;
};

export function Sky({
  state,
  palette,
  width,
  height,
  reducedMotion,
  weather = null,
  quiet = false,
  gap = null,
  scroll,
}: Props) {
  const systemReduced = useReducedMotion();
  const still = reducedMotion ?? systemReduced;
  const { sun, moon, phase } = state;
  const wl = lookForWeather(weather, phase);
  const moonUp = moon.aboveHorizon && !sun.aboveHorizon;
  // Under heavy cloud the moon glows faintly through instead of vanishing, so its phase still shows.
  const clouded = wl.cloudCover > 0.85 ? MOON_THROUGH_CLOUD : 1;
  const radius = Math.min(width, height) * 0.24;
  const moonRadius = radius * 0.32;
  const moonPos = placeMoon(moon.altitudeDeg, moonRadius, width, height, MAX_CONTENT_WIDTH, gap);
  const faint = moonPos.where === 'behind' || (quiet && moonPos.where === 'gap');
  const moonLevel = !moonUp ? 0 : faint ? MOON_BEHIND_TEXT : clouded;

  // One transition progress (0 = previous look, 1 = current) drives every layer.
  const fade = useSharedValue(1);
  const look: Look = {
    palette,
    stars: STAR_LEVEL[phase] * wl.dimStars,
    sun: sun.aboveHorizon && !wl.hideSun ? 1 : 0,
    moon: moonLevel,
    cover: wl.cloudCover,
    tone: wl.cloudTone,
    rain: wl.rain,
    snow: wl.snow,
    fog: wl.fog,
    lightning: wl.lightning,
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
    // Changing page only dims or brightens the moon. Be quick, or it lingers behind the new text.
    const onlyMoon = sameLook({ ...from, moon: to.moon }, to);
    const { slow, sky } = motion.duration;
    fade.value = withTiming(1, { duration: onlyMoon ? slow : sky });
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

  const presence = (k: 'cover' | 'rain' | 'snow' | 'fog' | 'lightning') => ({
    from: from[k] > 0 ? 1 : 0,
    to: to[k] > 0 ? 1 : 0,
  });
  const coverOp = useBlendedNumber(fade, presence('cover').from, presence('cover').to);
  const rainOp = useBlendedNumber(fade, presence('rain').from, presence('rain').to);
  const snowOp = useBlendedNumber(fade, presence('snow').from, presence('snow').to);
  const fogOp = useBlendedNumber(fade, presence('fog').from, presence('fog').to);
  const lightOp = useBlendedNumber(fade, presence('lightning').from, presence('lightning').to);
  // Layers keep their last strength while fading out.
  const latest = (k: 'cover' | 'rain' | 'snow' | 'fog' | 'lightning') => to[k] || from[k];
  const time = palette.scheme === 'dark' ? 'night' : 'day';
  const toneLook = to.cover > 0 ? to : from;

  const sunPos = sunPosition(sun.dayProgress, sun.altitudeDeg, width, height);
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
        {latest('cover') > 0 ? (
          <Group key="clouds">
            <CloudDeck
              width={width}
              height={height}
              clock={clock}
              opacity={coverOp}
              intensity={1}
              still={still}
              cover={latest('cover')}
              tone={CLOUD_TONES[time][toneLook.tone]}
            />
          </Group>
        ) : null}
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
            radius={moonRadius}
            scroll={moonPos.where === 'gap' ? scroll : undefined}
            illumination={moon.illumination}
            waxing={moon.waxing}
            fade={fade}
            visible={{ from: from.moon, to: to.moon }}
            color={pairOf((p) => p.moon)}
          />
        ) : null}
        {latest('fog') > 0 ? (
          <Group key="fog">
            <Fog
              width={width}
              height={height}
              clock={clock}
              opacity={fogOp}
              intensity={latest('fog')}
              still={still}
            />
          </Group>
        ) : null}
        {latest('rain') > 0 ? (
          <Group key="rain">
            <Rain
              width={width}
              height={height}
              clock={clock}
              opacity={rainOp}
              intensity={latest('rain')}
              still={still}
              color={RAIN_COLOR[time]}
            />
          </Group>
        ) : null}
        {latest('snow') > 0 ? (
          <Group key="snow">
            <Snow
              width={width}
              height={height}
              clock={clock}
              opacity={snowOp}
              intensity={latest('snow')}
              still={still}
              color={SNOW_COLOR[time]}
            />
          </Group>
        ) : null}
        {latest('lightning') > 0 ? (
          <Group key="lightning">
            <Lightning
              width={width}
              height={height}
              clock={clock}
              opacity={lightOp}
              intensity={latest('lightning')}
              still={still}
            />
          </Group>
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
