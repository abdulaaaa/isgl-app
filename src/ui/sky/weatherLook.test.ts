import type { Weather, WeatherCondition } from '../../domain/weather';
import { relativeLuminance, skyPalettes } from '../theme';
import { applyWeatherToPalette, lookForWeather } from './weatherLook';

const w = (
  condition: WeatherCondition,
  intensity: Weather['intensity'] = 'heavy',
  extra: Partial<Weather> = {},
): Weather => ({
  condition,
  intensity,
  freezing: false,
  cloudCover: 0.5,
  temperatureF: 50,
  isDay: true,
  observedAt: new Date(2026, 11, 23, 12),
  ...extra,
});

describe('lookForWeather', () => {
  it('null gives fair-weather defaults', () => {
    const day = lookForWeather(null, 'midday');
    expect(day.cloudCover).toBeGreaterThan(0);
    expect(day.cloudTone).toBe('light');
    expect(day.rain + day.snow + day.fog + day.lightning).toBe(0);
    expect(day.hideSun).toBe(false);
    expect(lookForWeather(null, 'night').cloudCover).toBe(0);
  });
  it('rain has rain and dim stars, overcast hides the sun', () => {
    const r = lookForWeather(w('rain', 'heavy', { cloudCover: 0.9 }), 'midday');
    expect(r.rain).toBe(1);
    expect(r.cloudTone).toBe('dark');
    expect(r.hideSun).toBe(true);
    expect(lookForWeather(w('rain'), 'night').dimStars).toBeLessThan(0.3);
  });
  it('snow, fog, thunder', () => {
    expect(lookForWeather(w('snow', 'light'), 'midday').snow).toBeCloseTo(0.35);
    expect(lookForWeather(w('fog'), 'midday').fog).toBeGreaterThan(0);
    const t = lookForWeather(w('thunder'), 'night');
    expect(t.lightning).toBeGreaterThan(0);
    expect(t.rain).toBeGreaterThan(0);
  });
  it('clear leaves stars alone', () => {
    expect(lookForWeather(w('clear', 'moderate', { cloudCover: 0 }), 'night').dimStars).toBe(1);
  });
});

describe('applyWeatherToPalette', () => {
  const p = skyPalettes.midday;
  it('returns the same object for null, clear, partlyCloudy', () => {
    expect(applyWeatherToPalette(p, null)).toBe(p);
    expect(applyWeatherToPalette(p, w('clear'))).toBe(p);
    expect(applyWeatherToPalette(p, w('partlyCloudy'))).toBe(p);
  });
  it('greys overcast and keeps scheme', () => {
    const o = applyWeatherToPalette(p, w('overcast'));
    expect(o).not.toBe(p);
    expect(o.scheme).toBe(p.scheme);
    expect(o.name).toBe('midday+overcast');
    expect(o.skyTop).not.toBe(p.skyTop);
  });
  it('thunder is darker than the clear night sky or equal at worst', () => {
    const n = skyPalettes.night;
    const t = applyWeatherToPalette(n, w('thunder'));
    expect(relativeLuminance(t.skyTop)).toBeLessThanOrEqual(relativeLuminance(n.skyTop) + 0.02);
  });
  it('rain desaturates a day sky', () => {
    const r = applyWeatherToPalette(p, w('rain'));
    const spread = (hex: string) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      return Math.max(...c) - Math.min(...c);
    };
    expect(spread(r.skyTop)).toBeLessThan(spread(p.skyTop));
  });
});
