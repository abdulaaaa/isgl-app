import type { SkyState } from '../../domain/sky';
import type { Weather } from '../../domain/weather';
import { compositeOver, contrastRatio, dark, light, skyPalettes } from '../theme';
import { CLOUD_TONES, sceneFor } from './look';
import { makeClouds } from './shapes';

const noon = (moonUp = false): SkyState => ({
  phase: 'midday',
  sun: { altitudeDeg: 40, azimuthDeg: 180, aboveHorizon: true, dayProgress: 0.5 },
  moon: {
    altitudeDeg: 35,
    azimuthDeg: 90,
    aboveHorizon: moonUp,
    illumination: 0.3,
    phase: 0.2,
    waxing: true,
    rise: null,
    set: null,
    astronomical: true,
  },
  nextPhaseChangeAt: null,
});
const lookAt = (state: SkyState, palette = dark, weather: Weather | null = null) =>
  sceneFor(state, palette, weather, 1440, 900).look;

describe('the dark appearance by day', () => {
  it('shows stars instead of the sun', () => {
    expect(lookAt(noon())).toMatchObject({ sun: 0, stars: 1, cover: 0 });
  });

  it('shows the moon only when it is really up', () => {
    expect(lookAt(noon(true)).moon).toBe(1);
    expect(lookAt(noon(false)).moon).toBe(0);
  });

  it('leaves the light and automatic skies as they were', () => {
    for (const palette of [light, skyPalettes.midday]) {
      expect(lookAt(noon(true), palette)).toMatchObject({ sun: 1, stars: 0, moon: 0 });
    }
  });
});

it('keeps text readable over a fair-weather cloud at night', () => {
  const thickest = Math.max(...makeClouds(1).map((c) => c.o));
  const alpha = Math.round(thickest * 255)
    .toString(16)
    .padStart(2, '0');
  const cloud = compositeOver(CLOUD_TONES.night.light + alpha, dark.skyTop);
  const card = compositeOver(dark.glass, cloud);
  expect(contrastRatio(dark.ink, card)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(dark.inkMuted, card)).toBeGreaterThanOrEqual(4.5);
});
