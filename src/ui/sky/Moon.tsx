import { Circle, Group, Path } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import { useBlendedColor, useBlendedNumber, type ColorPair } from './blend';
import { MOON_GLOW, moonCraters, moonTerminator } from './geometry';

type Props = {
  x: number;
  y: number;
  radius: number;
  illumination: number;
  waxing: boolean;
  fade: SharedValue<number>;
  visible: { from: number; to: number };
  color: ColorPair;
  /** How far the page it sits on has scrolled. */
  scroll?: SharedValue<number>;
};

const CRATERS = moonCraters();
const CRATER_INK = '#2a3042';
const EARTHSHINE = '#9fb4d8';

/** Astronomical moon: halo, earthshine disc, and the lit region with maria texture. */
export function Moon({ x, y, radius, illumination, waxing, fade, visible, color, scroll }: Props) {
  const shape = moonTerminator(illumination, waxing, radius);
  const disc = moonTerminator(1, true, radius).path;
  const opacity = useBlendedNumber(fade, visible.from, visible.to);
  const c = useBlendedColor(fade, color.from, color.to);
  const at = useDerivedValue(() => [{ translateX: x }, { translateY: y - (scroll?.value ?? 0) }]);
  const k = Math.min(1, Math.max(0, illumination));
  return (
    <Group opacity={opacity}>
      <Group transform={at}>
        <Circle cx={0} cy={0} r={radius * MOON_GLOW} color={c} opacity={0.025 + 0.03 * k} />
        <Circle cx={0} cy={0} r={radius * 2.2} color={c} opacity={0.03 + 0.04 * k} />
        <Circle cx={0} cy={0} r={radius * 1.5} color={c} opacity={0.04 + 0.06 * k} />
        <Circle cx={0} cy={0} r={radius} color={EARTHSHINE} opacity={0.13} />
        <Group clip={disc}>
          {CRATERS.map((cr, i) => (
            <Circle
              key={i}
              cx={cr.x * radius}
              cy={cr.y * radius}
              r={cr.r * radius}
              color={CRATER_INK}
              opacity={0.05 * cr.shade}
            />
          ))}
        </Group>
        {shape.path ? (
          <>
            <Path path={shape.path} color={c} opacity={0.92} />
            <Group clip={shape.path}>
              {CRATERS.map((cr, i) => (
                <Circle
                  key={i}
                  cx={cr.x * radius}
                  cy={cr.y * radius}
                  r={cr.r * radius}
                  color={CRATER_INK}
                  opacity={0.22 * cr.shade}
                />
              ))}
            </Group>
          </>
        ) : null}
      </Group>
    </Group>
  );
}
