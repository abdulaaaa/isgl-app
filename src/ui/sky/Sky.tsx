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
} from 'react-native-reanimated';

import type { SkyState } from '../../domain/sky';
import type { Weather } from '../../domain/weather';
import { motion, type Palette } from '../theme';
import { stepClock } from './geometry';
import { Horizon } from './Horizon';
import { Moon } from './Moon';
import { Stars } from './Stars';
import { Sun } from './Sun';
import { useBlendedNumber } from './blend';
import {
  CLOUD_TONES,
  RAIN_COLOR,
  sameLook,
  sceneFor,
  SKY_CLOCK_MS,
  SKY_TICK_MS,
  SNOW_COLOR,
} from './look';
import { CloudDeck } from './weather/CloudDeck';
import { Fog } from './weather/Fog';
import { Lightning } from './weather/Lightning';
import { Rain } from './weather/Rain';
import { Snow } from './weather/Snow';

type Props = {
  state: SkyState;
  palette: Palette;
  width: number;
  height: number;
  reducedMotion?: boolean;
  weather?: Weather | null;
};

export function Sky({ state, palette, width, height, reducedMotion, weather = null }: Props) {
  const systemReduced = useReducedMotion();
  const still = reducedMotion ?? systemReduced;
  const { moon } = state;
  const {
    look,
    sun: sunPos,
    moon: moonPos,
    radius,
    moonRadius,
  } = sceneFor(state, palette, weather, width, height);

  // One transition progress (0 = previous look, 1 = current) drives every layer.
  const fade = useSharedValue(1);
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
