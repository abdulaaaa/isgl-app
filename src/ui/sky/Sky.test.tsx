import { act, render } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { SkyState } from '../../domain/sky';
import { dark, light, skyPalettes, type SkyPhase } from '../theme';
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

beforeEach(() => {
  jest.clearAllMocks();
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

  it('starts one repeating clock animation', async () => {
    await render(<Sky state={stateFor('night')} palette={dark} width={390} height={260} />);
    expect(reanimatedSpies.withRepeat).toHaveBeenCalledTimes(1);
  });

  it('starts no repeating animation with reducedMotion prop', async () => {
    await render(
      <Sky state={stateFor('night')} palette={dark} width={390} height={260} reducedMotion />,
    );
    expect(reanimatedSpies.withRepeat).not.toHaveBeenCalled();
  });

  it('starts no repeating animation when the system prefers reduced motion', async () => {
    reanimatedSpies.reducedMotion = true;
    await render(<Sky state={stateFor('night')} palette={dark} width={390} height={260} />);
    expect(reanimatedSpies.withRepeat).not.toHaveBeenCalled();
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
    const started = reanimatedSpies.withRepeat.mock.calls.length;
    expect(started).toBe(1);
    reanimatedSpies.cancelAnimation.mockClear();

    await act(async () => {
      handler?.('background');
    });
    expect(reanimatedSpies.cancelAnimation).toHaveBeenCalledTimes(1);

    await act(async () => {
      handler?.('active');
    });
    expect(reanimatedSpies.withRepeat).toHaveBeenCalledTimes(started + 1);

    await unmount();
    expect(remove).toHaveBeenCalled();
  });

  it('cross-fades when the palette changes', async () => {
    const { rerender } = await render(
      <Sky state={stateFor('midday')} palette={skyPalettes.midday} width={390} height={260} />,
    );
    reanimatedSpies.withTiming.mockClear();
    await rerender(
      <Sky state={stateFor('sunset')} palette={skyPalettes.sunset} width={390} height={260} />,
    );
    expect(reanimatedSpies.withTiming).toHaveBeenCalledWith(1, { duration: 1200 });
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
