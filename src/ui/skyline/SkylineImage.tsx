import { Canvas, Group, ImageSVG, Skia } from '@shopify/react-native-skia';
import { useIsFocused } from 'expo-router';
import { useContext, useEffect, useMemo } from 'react';
import { AppState, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import type { SkylineLayer } from './drawing';
import { farOffset, lean, SWAY_LOOP_MS, SWAY_TICK_MS } from './motion';
import { Remaining } from './SkylineScroll';

/**
 * Phone apps: Skia is already there for the sky, and draws each layer's SVG once. Only the two
 * small tree layers are drawn again, and only while they are on the screen.
 */
export function SkylineImage({
  layers,
  width,
  height,
}: {
  layers: SkylineLayer[];
  width: number;
  height: number;
}) {
  const still = useReducedMotion();
  const remaining = useContext(Remaining);
  const wind = useWind(!still, remaining, height);
  const rise = useAnimatedStyle(() => ({
    transform: [{ translateY: still || !remaining ? 0 : farOffset(remaining.value, height) }],
  }));
  return (
    <View style={{ width, height }}>
      {layers.map((layer) => (
        <Animated.View
          key={layer.key}
          style={[
            { position: 'absolute', left: 0, top: layer.top },
            layer.key === 'far' ? rise : null,
          ]}
        >
          <Layer layer={layer} width={width} wind={wind} />
        </Animated.View>
      ))}
    </View>
  );
}

function Layer({
  layer: { key, svg, height, ground },
  width,
  wind,
}: {
  layer: SkylineLayer;
  width: number;
  wind: SharedValue<number>;
}) {
  const picture = useMemo(() => Skia.SVG.MakeFromString(svg), [svg]);
  if (!picture) return null;
  const image = <ImageSVG svg={picture} x={0} y={0} width={width} height={height} />;
  return (
    <Canvas style={{ width, height }}>
      {ground === undefined ? (
        image
      ) : (
        <Swaying ground={ground} wind={wind} lag={key === 'treesFront' ? 0 : 0.15}>
          {image}
        </Swaying>
      )}
    </Canvas>
  );
}

function Swaying({
  ground,
  wind,
  lag,
  children,
}: {
  ground: number;
  wind: SharedValue<number>;
  lag: number;
  children: React.ReactNode;
}) {
  // Skia slants by the tangent. Heights above the ground are negative, so minus leans right.
  const transform = useDerivedValue(() => [
    { translateY: ground },
    { matrix: [1, -lean(wind.value, lag), 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] as const },
    { translateY: -ground },
  ]);
  return <Group transform={transform}>{children}</Group>;
}

/** A clock for the wind. It stops when the skyline is out of sight, so it costs no battery. */
function useWind(on: boolean, remaining: SharedValue<number> | null, height: number) {
  const focused = useIsFocused();
  const clock = useSharedValue(0);
  const since = useSharedValue(0);
  const { setActive } = useFrameCallback((frame) => {
    'worklet';
    if (remaining && remaining.value >= height) return;
    since.value += frame.timeSincePreviousFrame ?? 0;
    if (since.value < SWAY_TICK_MS) return;
    clock.value = (clock.value + since.value) % SWAY_LOOP_MS;
    since.value = 0;
  }, false);
  useEffect(() => {
    const run = (state: string | null | undefined) =>
      setActive(on && focused && state !== 'background' && state !== 'inactive');
    run(AppState.currentState);
    const sub = AppState.addEventListener('change', run);
    return () => {
      sub.remove();
      setActive(false);
    };
  }, [on, focused, setActive]);
  return clock;
}
