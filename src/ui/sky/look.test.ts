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
  it('is plain: no sun, stars or moon', () => {
    expect(lookAt(noon(true))).toMatchObject({ sun: 0, stars: 0, moon: 0, cover: 0 });
  });

  it('has clouds that text can be read over', () => {
    const cloudy: Weather = {
      condition: 'partlyCloudy',
      intensity: 'moderate',
      freezing: false,
      cloudCover: 0.5,
      temperatureF: 60,
      isDay: true,
      observedAt: new Date(0),
    };
    const { cover, tone } = lookAt(noon(), dark, cloudy);
    const thickest = Math.max(...makeClouds(cover).map((c) => c.o));
    const alpha = Math.round(thickest * 255)
      .toString(16)
      .padStart(2, '0');
    const card = compositeOver(
      dark.glass,
      compositeOver(CLOUD_TONES.night[tone] + alpha, dark.skyTop),
    );
    expect(contrastRatio(dark.ink, card)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(dark.inkMuted, card)).toBeGreaterThanOrEqual(4.5);
    // Everywhere else they keep their colour.
    expect(lookAt(noon(), skyPalettes.midday, cloudy).tone).toBe('light');
  });

  it('leaves the light and automatic skies as they were', () => {
    for (const palette of [light, skyPalettes.midday]) {
      expect(lookAt(noon(true), palette)).toMatchObject({ sun: 1, stars: 0, moon: 0 });
    }
  });
});
