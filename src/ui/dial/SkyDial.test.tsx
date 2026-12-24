import { render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { wallTimeToInstant } from '../../domain/time';
import { light } from '../theme';
import type { DialMarker } from './dialGeometry';
import { SkyDial } from './SkyDial';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@shopify/react-native-skia', () => require('../sky/testMocks').skiaMock());
jest.mock('react-native-reanimated', () => require('../sky/testMocks').reanimatedMock());
/* eslint-enable @typescript-eslint/no-require-imports */

const TZ = 'America/Indiana/Indianapolis';
const D = '2026-12-23';
const at = (t: string) => wallTimeToInstant(D, t, TZ);
const mk = (id: string, label: string, t: string | null): DialMarker => ({
  id,
  label,
  kind: 'athan',
  at: t ? at(t) : null,
});

function count(node: unknown, type: string): number {
  if (!node) return 0;
  if (Array.isArray(node)) return node.reduce((n: number, c) => n + count(c, type), 0);
  const n = node as { type?: string; children?: unknown[] | null };
  return (n.type === type ? 1 : 0) + count(n.children ?? [], type);
}

describe('SkyDial', () => {
  it('draws a marker per non-null time, labels itself, renders children', async () => {
    const markers = [
      mk('fajr', 'Fajr', '06:00'),
      mk('dhuhr', 'Dhuhr', '12:30'),
      mk('asr', 'Asr', null),
    ];
    const r = await render(
      <SkyDial
        size={300}
        date={D}
        markers={markers}
        now={at('13:00')}
        palette={light}
        testID="dial"
      >
        <Text>Center</Text>
      </SkyDial>,
    );
    expect(r.getByLabelText('Day dial. Passed: Fajr, Dhuhr. No more prayers today.')).toBeTruthy();
    expect(r.getByText('Center')).toBeTruthy();
    // 2 markers (fajr passed, dhuhr passed) + next-glow none + orb glow + orb core
    expect(count(r.toJSON(), 'SkiaCircle')).toBe(4);
  });

  it('renders only sun segments for an empty schedule', async () => {
    const markers = [mk('fajr', 'Fajr', null), mk('dhuhr', 'Dhuhr', null)];
    const r = await render(
      <SkyDial size={300} date={D} markers={markers} now={at('13:00')} palette={light} />,
    );
    expect(r.getByLabelText(/Passed: none/)).toBeTruthy();
    expect(count(r.toJSON(), 'SkiaPath')).toBe(7 + 2); // 7 segments + 2 ticks
    expect(count(r.toJSON(), 'SkiaCircle')).toBe(2); // orb only
  });

  function circleColors(node: unknown, out: string[] = []): string[] {
    if (!node) return out;
    if (Array.isArray(node)) {
      node.forEach((c) => circleColors(c, out));
      return out;
    }
    const n = node as { type?: string; props?: { color?: string }; children?: unknown[] | null };
    if (n.type === 'SkiaCircle' && n.props?.color) out.push(n.props.color);
    circleColors(n.children ?? [], out);
    return out;
  }

  it('shows the sun at midday and the moon at night, today only', async () => {
    const markers = [mk('fajr', 'Fajr', '06:46')];
    const noon = await render(
      <SkyDial size={300} date={D} markers={markers} now={at('12:30')} palette={light} />,
    );
    expect(circleColors(noon.toJSON())).toContain(light.sun);
    const night = await render(
      <SkyDial size={300} date={D} markers={markers} now={at('22:30')} palette={light} />,
    );
    expect(circleColors(night.toJSON())).toContain(light.moon);
    expect(circleColors(night.toJSON())).not.toContain(light.sun);
  });

  it('hides the sun/moon hand on a browsed date', async () => {
    const markers = [mk('fajr', 'Fajr', '06:46')];
    const tomorrowNoon = wallTimeToInstant('2026-12-22', '12:30', TZ);
    const r = await render(
      <SkyDial size={300} date={D} markers={markers} now={tomorrowNoon} palette={light} />,
    );
    expect(circleColors(r.toJSON())).not.toContain(light.sun);
    expect(circleColors(r.toJSON())).not.toContain(light.moon);
  });
});
