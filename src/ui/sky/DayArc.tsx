import { Canvas, Circle, Group, Path } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { View } from 'react-native';

import type { Palette } from '../theme';
import { arcPoint } from './geometry';

export type DayArcEvent = { id: string; at: Date; label: string; kind: string };

type Props = {
  events: DayArcEvent[];
  width: number;
  height: number;
  now: Date;
  palette: Palette;
};

const STEPS = 48;

function arcPathString(w: number, h: number): string {
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const p = arcPoint(i / STEPS, w, h);
    return `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
  }).join(' ');
}

/** Decorative curve of the day: Fajr at the left to Isha at the right. */
export function DayArc({ events, width, height, now, palette }: Props) {
  const path = useMemo(() => arcPathString(width, height), [width, height]);
  const sorted = useMemo(
    () => [...events].sort((a, b) => a.at.getTime() - b.at.getTime()),
    [events],
  );
  const first = sorted[0]?.at.getTime();
  const last = sorted[sorted.length - 1]?.at.getTime();
  const frac = (ms: number) =>
    first == null || last == null || last <= first
      ? 0
      : Math.min(1, Math.max(0, (ms - first) / (last - first)));
  const progress = frac(now.getTime());
  const nowPoint = arcPoint(progress, width, height);

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Canvas style={{ width, height }} accessibilityElementsHidden>
        <Path
          path={path}
          style="stroke"
          strokeWidth={2}
          strokeCap="round"
          color={palette.hairline}
          start={progress}
          end={1}
        />
        <Path
          path={path}
          style="stroke"
          strokeWidth={2}
          strokeCap="round"
          color={palette.ink}
          start={0}
          end={progress}
        />
        <Group>
          {sorted.map((e) => {
            const p = arcPoint(frac(e.at.getTime()), width, height);
            const elapsed = e.at.getTime() <= now.getTime();
            return (
              <Circle
                key={e.id}
                cx={p.x}
                cy={p.y}
                r={3}
                color={elapsed ? palette.ink : palette.inkFaint}
              />
            );
          })}
        </Group>
        <Circle cx={nowPoint.x} cy={nowPoint.y} r={6} color={palette.background} />
        <Circle
          cx={nowPoint.x}
          cy={nowPoint.y}
          r={6}
          style="stroke"
          strokeWidth={2}
          color={palette.accent}
        />
      </Canvas>
    </View>
  );
}
