import { Canvas, Circle, Group, Path, RadialGradient, vec } from '@shopify/react-native-skia';
import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { MASJID } from '../../config/masjid';
import { localDateOf, wallTimeToInstant } from '../../domain/time';
import { formatTime } from '../../features/today/viewModel';
import type { Palette } from '../theme';
import {
  angleFor,
  dialA11yLabel,
  passedState,
  sunSegments,
  type DialMarker,
  type DialSegment,
} from './dialGeometry';

type Props = {
  size: number;
  date: string;
  markers: DialMarker[];
  now: Date;
  palette: Palette;
  children?: ReactNode;
  testID?: string;
};

const SEG_COLOR: Record<DialSegment['kind'], string> = {
  night: '#0B1233CC',
  astroTwilight: '#2B2F6BCC',
  civilTwilight: '#D98A9CCC',
  day: '#8EC5F0CC',
};

function polar(cx: number, cy: number, r: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  return { x: cx + r * Math.sin(a), y: cy - r * Math.cos(a) };
}

function arcPath(cx: number, cy: number, r: number, from: number, to: number): string {
  const span = Math.min(359.99, Math.max(0, to - from));
  const a = polar(cx, cy, r, from);
  const b = polar(cx, cy, r, from + span);
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 ${span > 180 ? 1 : 0} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

const unwrap = (d: number) => (d < 180 ? d + 360 : d);

/** 24-hour dial of the masjid's local day: sky-shaded ring, prayer markers, sun/moon at now. */
export function SkyDial({ size, date, markers, now, palette, children, testID }: Props) {
  const stroke = size * 0.11;
  const c = size / 2;
  const r = c - stroke / 2 - 6;
  const dayStart = useMemo(() => wallTimeToInstant(date, '00:00', MASJID.timeZone), [date]);
  const segments = useMemo(() => sunSegments(date, MASJID.latitude, MASJID.longitude), [date]);
  const { passed, next, filledToDeg } = passedState(markers, now);
  const label = dialA11yLabel(markers, now, (d) => formatTime(d));
  // Keep the angle on the dial even if `now` is outside this date (e.g. a browsed day).
  const nowDeg = ((angleFor(now, dayStart) % 360) + 360) % 360;
  const nowU = unwrap(nowDeg);
  const isDay = segments.some((s) => s.kind === 'day' && nowU >= s.startDeg && nowU <= s.endDeg);
  const orb = polar(c, c, r, nowDeg);
  const orbColor = isDay ? palette.sun : palette.moon;
  const sameDay = localDateOf(now, MASJID.timeZone) === date;
  const firstAthan = markers
    .filter((m) => m.kind === 'athan' && m.at)
    .map((m) => angleFor(m.at as Date, dayStart))
    .sort((a, b) => unwrap(a) - unwrap(b))[0];

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ width: size, height: size }}
    >
      <Canvas style={{ width: size, height: size }} pointerEvents="none">
        {segments.map((s) => (
          <Path
            key={`${s.kind}-${s.startDeg}`}
            path={arcPath(c, c, r, s.startDeg, s.endDeg)}
            style="stroke"
            strokeWidth={stroke}
            color={SEG_COLOR[s.kind]}
          />
        ))}
        {sameDay && filledToDeg != null && firstAthan != null ? (
          <Path
            path={arcPath(c, c, r + stroke / 2 + 2, unwrap(firstAthan), unwrap(filledToDeg))}
            style="stroke"
            strokeWidth={3}
            strokeCap="round"
            color={palette.ink}
            opacity={0.85}
          />
        ) : null}
        {[0, 180].map((deg) => {
          const a = polar(c, c, r - stroke / 2 - 3, deg);
          const b = polar(c, c, r - stroke / 2 - 9, deg);
          return (
            <Path
              key={deg}
              path={`M ${a.x} ${a.y} L ${b.x} ${b.y}`}
              style="stroke"
              strokeWidth={2}
              color={palette.inkFaint}
            />
          );
        })}
        <Group>
          {markers.map((m) => {
            if (!m.at) return null;
            const p = polar(c, c, r, angleFor(m.at, dayStart));
            if (m.kind === 'sunrise') {
              return <Circle key={m.id} cx={p.x} cy={p.y} r={2} color={palette.ink} />;
            }
            const isNext = m.id === next;
            const filled = passed.includes(m.id) || isNext;
            return (
              <Group key={m.id}>
                {isNext ? (
                  <Circle
                    cx={p.x}
                    cy={p.y}
                    r={stroke * 0.8}
                    color={palette.accent}
                    opacity={0.35}
                  />
                ) : null}
                <Circle
                  cx={p.x}
                  cy={p.y}
                  r={stroke * 0.3}
                  color={isNext ? palette.accent : palette.ink}
                  style={filled ? 'fill' : 'stroke'}
                  strokeWidth={2}
                />
              </Group>
            );
          })}
        </Group>
        {/* A browsed day has no "now" on it, so the sun/moon hand only shows for today. */}
        {sameDay ? (
          <>
            <Circle cx={orb.x} cy={orb.y} r={stroke * 1.1}>
              <RadialGradient
                c={vec(orb.x, orb.y)}
                r={stroke * 1.1}
                colors={[`${orbColor}AA`, `${orbColor}00`]}
              />
            </Circle>
            <Circle cx={orb.x} cy={orb.y} r={stroke * 0.38} color={orbColor} />
          </>
        ) : null}
      </Canvas>
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.center]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
