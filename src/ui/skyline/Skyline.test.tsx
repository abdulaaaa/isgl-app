import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { SkyState } from '../../domain/sky';
import type { Weather } from '../../domain/weather';
import { moonTerminator } from '../sky/geometry';
import { ThemeProvider, type Appearance } from '../theme';
import { COLORS } from './colors';
import { MOON_RADIUS } from './drawing';
import { Skyline } from './Skyline';

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));

const mockDrawn = jest.fn();
jest.mock('./SkylineImage', () => ({
  SkylineImage: (p: { layers: { svg: string }[] }) => {
    mockDrawn(p.layers.map((l) => l.svg).join(''));
    return null;
  },
}));

const sky = (over: { up?: boolean; day?: boolean } = {}): SkyState => ({
  phase: over.day ? 'midday' : 'night',
  sun: {
    altitudeDeg: over.day ? 40 : -40,
    azimuthDeg: 0,
    aboveHorizon: !!over.day,
    dayProgress: null,
  },
  moon: {
    altitudeDeg: 30,
    azimuthDeg: 0,
    aboveHorizon: over.up ?? true,
    illumination: 0.3,
    phase: 0.2,
    waxing: true,
    rise: null,
    set: null,
    astronomical: true,
  },
  nextPhaseChangeAt: null,
});
const weather = (condition: Weather['condition'], cloudCover: number): Weather => ({
  condition,
  intensity: 'moderate',
  freezing: false,
  cloudCover,
  temperatureF: 30,
  isDay: false,
  observedAt: new Date(0),
});
const moonPath = moonTerminator(0.3, true, MOON_RADIUS).path;

async function drawn(state: SkyState, w: Weather | null = null, appearance: Appearance = 'dark') {
  mockDrawn.mockClear();
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, bottom: 0, left: 0, right: 0 },
      }}
    >
      <ThemeProvider appearance={appearance} skyPhase={state.phase}>
        <Skyline sky={state} weather={w} crowd="full" />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return String(mockDrawn.mock.lastCall![0]);
}

beforeEach(() => {
  mockWidth = 390;
});

it("shows tonight's real moon shape on a phone", async () => {
  expect(await drawn(sky())).toContain(moonPath);
});

it('hides the moon when it is down, by day, or behind thick cloud', async () => {
  expect(await drawn(sky({ up: false }))).not.toContain(moonPath);
  expect(await drawn(sky({ day: true }))).not.toContain(moonPath);
  expect(await drawn(sky(), weather('overcast', 1))).not.toContain(moonPath);
});

it('never shows a second moon on a wide window, where the sky already has one', async () => {
  mockWidth = 1440;
  expect(await drawn(sky())).not.toContain(moonPath);
});

it('draws the dark road in the dark appearance, even by day', async () => {
  const [day, night] = [sky({ day: true }), sky()];
  expect(await drawn(day, null, 'dark')).toContain(COLORS.night.road);
  expect(await drawn(night, null, 'dark')).toContain(COLORS.night.road);
  expect(await drawn(day, null, 'auto')).toContain(COLORS.day.road);
  expect(await drawn(night, null, 'auto')).toContain(COLORS.night.road);
});

it('has a black road in the Purdue colours, and is otherwise the night drawing', async () => {
  const purdue = await drawn(sky(), null, 'purdue');
  expect(purdue).not.toContain(COLORS.night.road);
  expect(purdue).toContain(COLORS.night.brick);
});

it('is decoration only: hidden from screen readers', async () => {
  await drawn(sky());
  expect(screen.queryByTestId('skyline')).toBeNull();
  expect(screen.getByTestId('skyline', { includeHiddenElements: true })).toBeTruthy();
});
