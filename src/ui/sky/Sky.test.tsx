import { act, render } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { SkyState } from '../../domain/sky';
import { dark, light, skyPalettes, type SkyPhase } from '../theme';
import type { Weather, WeatherCondition } from '../../domain/weather';
import { DayArc } from './DayArc';
import { Sky } from './Sky';
import { reanimatedSpies } from './testMocks';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@shopify/react-native-skia', () => require('./testMocks').skiaMock());
jest.mock('react-native-reanimated', () => require('./testMocks').reanimatedMock());
/* eslint-enable @typescript-eslint/no-require-imports */

const PHASES: SkyPhase[] = [
  'preDawn',
  'fajrTwilight',
  'sunrise',
  'morning',
  'midday',
  'afternoon',
  'goldenHour',
  'sunset',
  'eveningTwilight',
  'night',
  'lastThird',
];
const DAY = new Set<SkyPhase>([
  'sunrise',
  'morning',
  'midday',
  'afternoon',
  'goldenHour',
  'sunset',
]);

function stateFor(phase: SkyPhase): SkyState {
  const day = DAY.has(phase);
  return {
    phase,
    sun: {
      altitudeDeg: day ? 40 : -30,
      azimuthDeg: 180,
      aboveHorizon: day,
      dayProgress: day ? 0.5 : null,
    },
    moon: {
      altitudeDeg: 35,
      azimuthDeg: 90,
      aboveHorizon: !day,
      illumination: 0.3,
      phase: 0.2,
      waxing: true,
      rise: null,
      set: null,
      astronomical: true,
    },
    nextPhaseChangeAt: null,
  };
}

type Node = { type: string; props: Record<string, any>; children?: (Node | string)[] | null };

function findAll(root: unknown, type: string): Node[] {
  const out: Node[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    const node = n as Node;
    if (node.type === type) out.push(node);
    (node.children ?? []).forEach(walk);
  };
  walk(root);
  return out;
}

beforeEach(() => {
  jest.clearAllMocks();
  reanimatedSpies.withTiming.mockImplementation((to: number) => to);
  reanimatedSpies.reducedMotion = false;
});

describe('<Sky>', () => {
  it.each(PHASES)('renders for %s with sky, light and dark palettes', async (phase) => {
    for (const palette of [skyPalettes[phase], light, dark]) {
      const { toJSON, unmount } = await render(
        <Sky state={stateFor(phase)} palette={palette} width={390} height={260} />,
      );
      expect(toJSON()).toBeTruthy();
      await unmount();
    }
  });

  it('is hidden from accessibility', async () => {
    const { toJSON } = await render(
      <Sky state={stateFor('midday')} palette={light} width={390} height={260} />,
    );
    expect(JSON.stringify(toJSON())).toContain('no-hide-descendants');
  });

  it('activates the frame callback when motion is allowed', async () => {
    await render(<Sky state={stateFor('night')} palette={dark} width={390} height={260} />);
    expect(reanimatedSpies.frame.setActive).toHaveBeenLastCalledWith(true);
  });

  it('keeps the frame callback inactive with reducedMotion prop', async () => {
    await render(
      <Sky state={stateFor('night')} palette={dark} width={390} height={260} reducedMotion />,
    );
    expect(reanimatedSpies.frame.setActive).not.toHaveBeenCalledWith(true);
  });

  it('keeps the frame callback inactive when the system prefers reduced motion', async () => {
    reanimatedSpies.reducedMotion = true;
    await render(<Sky state={stateFor('night')} palette={dark} width={390} height={260} />);
    expect(reanimatedSpies.frame.setActive).not.toHaveBeenCalledWith(true);
  });

  it('pauses in the background and resumes when active', async () => {
    let handler: ((s: string) => void) | undefined;
    const remove = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((
      _: string,
      h: (s: string) => void,
    ) => {
      handler = h;
      return { remove };
    }) as never);
    const { unmount } = await render(
      <Sky state={stateFor('night')} palette={dark} width={390} height={260} />,
    );
    expect(reanimatedSpies.frame.setActive).toHaveBeenLastCalledWith(true);

    await act(async () => {
      handler?.('background');
    });
    expect(reanimatedSpies.frame.setActive).toHaveBeenLastCalledWith(false);

    await act(async () => {
      handler?.('active');
    });
    expect(reanimatedSpies.frame.setActive).toHaveBeenLastCalledWith(true);

    await unmount();
    expect(remove).toHaveBeenCalled();
  });

  it('does not write the clock for frame deltas under 50 ms', async () => {
    await render(<Sky state={stateFor('night')} palette={dark} width={390} height={260} />);
    // The mocked shared values are plain refs, so run the callback and watch for throws only;
    // the throttle itself is unit-tested via stepClock.
    expect(() => reanimatedSpies.frame.callback?.({ timeSincePreviousFrame: 16 })).not.toThrow();
  });

  it('uses 4 or fewer twinkle opacity values for the stars', async () => {
    const { toJSON } = await render(
      <Sky state={stateFor('night')} palette={dark} width={390} height={260} />,
    );
    const groups = findAll(toJSON(), 'SkiaGroup').filter(
      (g) => typeof g.props.opacity === 'object' && g.props.opacity !== null,
    );
    const starCircles = findAll(toJSON(), 'SkiaCircle').filter((c) => c.props.cy !== undefined);
    expect(starCircles.length).toBeGreaterThanOrEqual(40);
    // Count groups directly wrapping star circles (those with an `opacity` number on children).
    const twinkle = groups.filter((g) =>
      (g.children ?? []).some(
        (c) => typeof c === 'object' && c.type === 'SkiaCircle' && c.props.r < 2,
      ),
    );
    expect(twinkle.length).toBeGreaterThan(0);
    expect(twinkle.length).toBeLessThanOrEqual(4);
  });

  it('cross-fades every layer from one progress value', async () => {
    const { rerender, toJSON } = await render(
      <Sky state={stateFor('night')} palette={skyPalettes.night} width={390} height={260} />,
    );
    // Hold the transition at 50%: the mocked withTiming returns the midpoint.
    reanimatedSpies.withTiming.mockImplementation(() => 0.5);
    reanimatedSpies.withTiming.mockClear();
    await rerender(
      <Sky state={stateFor('midday')} palette={skyPalettes.midday} width={390} height={260} />,
    );
    expect(reanimatedSpies.withTiming).toHaveBeenCalledTimes(1);
    expect(reanimatedSpies.withTiming).toHaveBeenCalledWith(1, { duration: 1200 });

    const values = findAll(toJSON(), 'SkiaGroup')
      .map((g) => g.props.opacity)
      .filter((o): o is { value: number } => typeof o === 'object' && o !== null)
      .map((o) => o.value);
    // stars 1 -> 0 gives 0.5; clouds 0 -> 1 gives 0.5; sun 0 -> 1 gives 0.5; moon 1 -> 0 gives 0.5
    expect(values.filter((v) => Math.abs(v - 0.5) < 1e-9).length).toBeGreaterThanOrEqual(4);
  });

  it('jumps straight to the new look with reduced motion', async () => {
    const { rerender } = await render(
      <Sky
        state={stateFor('night')}
        palette={skyPalettes.night}
        width={390}
        height={260}
        reducedMotion
      />,
    );
    reanimatedSpies.withTiming.mockClear();
    await rerender(
      <Sky
        state={stateFor('midday')}
        palette={skyPalettes.midday}
        width={390}
        height={260}
        reducedMotion
      />,
    );
    expect(reanimatedSpies.withTiming).not.toHaveBeenCalled();
  });
});

describe('<Sky> weather', () => {
  const weather = (
    condition: WeatherCondition,
    intensity: Weather['intensity'] = 'heavy',
    cloudCover = 0.9,
  ): Weather => ({
    condition,
    intensity,
    freezing: false,
    cloudCover,
    temperatureF: 40,
    isDay: true,
    observedAt: new Date(0),
  });
  const draw = async (phase: SkyPhase, w: Weather | null, reducedMotion = false) => {
    const { toJSON } = await render(
      <Sky
        state={stateFor(phase)}
        palette={skyPalettes[phase]}
        width={390}
        height={260}
        weather={w}
        reducedMotion={reducedMotion}
      />,
    );
    const json = toJSON();
    return {
      rain: findAll(json, 'SkiaPath').filter((p) => p.props.strokeWidth === 1.1).length,
      snow: findAll(json, 'SkiaPath').filter((p) => p.props.strokeWidth >= 2).length,
      fog: findAll(json, 'SkiaOval').filter((o) => o.props.width === 390 * 1.4).length,
      lightning: findAll(json, 'SkiaRect').filter((r) => r.props.color === '#f4f7ff').length,
      moon: findAll(json, 'SkiaCircle').filter((c) => c.props.r > 50).length,
    };
  };

  it('clear weather draws no rain, snow, fog or lightning', async () => {
    const r = await draw('midday', weather('clear', 'moderate', 0));
    expect([r.rain, r.snow, r.fog, r.lightning]).toEqual([0, 0, 0, 0]);
  });
  it('no weather draws none either', async () => {
    const r = await draw('midday', null);
    expect([r.rain, r.snow, r.fog, r.lightning]).toEqual([0, 0, 0, 0]);
  });
  it('rain draws rain only', async () => {
    const r = await draw('midday', weather('rain'));
    expect(r.rain).toBe(1);
    expect([r.snow, r.fog, r.lightning]).toEqual([0, 0, 0]);
  });
  it('snow draws snow', async () => {
    const r = await draw('midday', weather('snow'));
    expect(r.snow).toBeGreaterThan(0);
    expect(r.rain).toBe(0);
  });
  it('fog draws fog ovals', async () => {
    const r = await draw('midday', weather('fog'));
    expect(r.fog).toBe(3);
  });
  it('thunder draws lightning and rain', async () => {
    const r = await draw('night', weather('thunder'));
    expect(r.lightning).toBe(1);
    expect(r.rain).toBe(1);
  });
  it('shows the moon at night and hides it under heavy overcast', async () => {
    expect((await draw('night', null)).moon).toBeGreaterThan(0);
    expect((await draw('night', weather('overcast'))).moon).toBe(0);
  });
  it('reduced motion stops the clock and draws no lightning', async () => {
    const r = await draw('night', weather('thunder'), true);
    expect(r.lightning).toBe(0);
    expect(reanimatedSpies.frame.setActive).not.toHaveBeenCalledWith(true);
  });
  it('cross-fades when the weather changes', async () => {
    const { rerender } = await render(
      <Sky state={stateFor('midday')} palette={light} width={390} height={260} weather={null} />,
    );
    reanimatedSpies.withTiming.mockClear();
    await rerender(
      <Sky
        state={stateFor('midday')}
        palette={light}
        width={390}
        height={260}
        weather={weather('rain')}
      />,
    );
    expect(reanimatedSpies.withTiming).toHaveBeenCalledTimes(1);
  });
});

describe('<DayArc>', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 23, h, m);
  const events = [
    { id: 'fajr', at: at(6, 15), label: 'Fajr', kind: 'athan' },
    { id: 'sunrise', at: at(7, 45), label: 'Sunrise', kind: 'sun' },
    { id: 'dhuhr', at: at(12, 20), label: 'Dhuhr', kind: 'athan' },
    { id: 'asr', at: at(14, 30), label: 'Asr', kind: 'athan' },
    { id: 'maghrib', at: at(16, 40), label: 'Maghrib', kind: 'athan' },
    { id: 'isha', at: at(18, 5), label: 'Isha', kind: 'athan' },
  ];

  it('renders with now in the middle and is decorative', async () => {
    const { toJSON } = await render(
      <DayArc events={events} width={340} height={90} now={at(13)} palette={light} />,
    );
    const json = JSON.stringify(toJSON());
    expect(json).toContain('no-hide-descendants');
    expect(json).toContain('"accessibilityElementsHidden":true');
    // one dot per event plus the two "now" circles
    expect((json.match(/SkiaCircle/g) ?? []).length).toBe(events.length + 2);
  });

  it('renders with no events', async () => {
    const { toJSON } = await render(
      <DayArc events={[]} width={340} height={90} now={at(13)} palette={dark} />,
    );
    expect(toJSON()).toBeTruthy();
  });
});
