import { classifyWeatherCode, demoWeather, weatherLabel } from './weather';

const TABLE: [number, string, string, boolean][] = [
  [0, 'clear', 'moderate', false],
  [1, 'clear', 'moderate', false],
  [2, 'partlyCloudy', 'moderate', false],
  [3, 'overcast', 'moderate', false],
  [45, 'fog', 'moderate', false],
  [48, 'fog', 'moderate', false],
  [51, 'drizzle', 'light', false],
  [53, 'drizzle', 'moderate', false],
  [55, 'drizzle', 'heavy', false],
  [56, 'drizzle', 'light', true],
  [57, 'drizzle', 'heavy', true],
  [61, 'rain', 'light', false],
  [63, 'rain', 'moderate', false],
  [65, 'rain', 'heavy', false],
  [66, 'rain', 'light', true],
  [67, 'rain', 'heavy', true],
  [71, 'snow', 'light', false],
  [73, 'snow', 'moderate', false],
  [75, 'snow', 'heavy', false],
  [77, 'snow', 'light', false],
  [80, 'rain', 'light', false],
  [81, 'rain', 'moderate', false],
  [82, 'rain', 'heavy', false],
  [85, 'snow', 'light', false],
  [86, 'snow', 'heavy', false],
  [95, 'thunder', 'moderate', false],
  [96, 'thunder', 'heavy', false],
  [99, 'thunder', 'heavy', false],
];

describe('classifyWeatherCode', () => {
  it.each(TABLE)('code %i', (code, condition, intensity, freezing) => {
    expect(classifyWeatherCode(code, 0.5)).toEqual({ condition, intensity, freezing });
  });

  it('falls back to cloud cover for unknown codes', () => {
    expect(classifyWeatherCode(1234, 0.1)).toEqual({
      condition: 'clear',
      intensity: 'moderate',
      freezing: false,
    });
    expect(classifyWeatherCode(1234, 0.5).condition).toBe('partlyCloudy');
    expect(classifyWeatherCode(1234, 0.9).condition).toBe('overcast');
  });
});

describe('weatherLabel', () => {
  it('reads naturally', () => {
    expect(weatherLabel(classifyWeatherCode(71, 1))).toBe('Light snow');
    expect(weatherLabel(classifyWeatherCode(95, 1))).toBe('Thunderstorm');
    expect(weatherLabel(classifyWeatherCode(2, 1))).toBe('Partly cloudy');
    expect(weatherLabel(classifyWeatherCode(66, 1))).toBe('Freezing rain');
    expect(weatherLabel(classifyWeatherCode(65, 1))).toBe('Heavy rain');
    expect(weatherLabel(classifyWeatherCode(0, 0))).toBe('Clear');
  });
});

describe('demoWeather', () => {
  const now = new Date('2026-12-23T12:00:00Z');
  it('parses condition and intensity suffix', () => {
    expect(demoWeather('snow:heavy', now)).toMatchObject({ condition: 'snow', intensity: 'heavy' });
    expect(demoWeather('rain:light', now)).toMatchObject({ condition: 'rain', intensity: 'light' });
    expect(demoWeather('fog', now)).toMatchObject({
      condition: 'fog',
      intensity: 'moderate',
      observedAt: now,
    });
  });
  it('returns null for invalid or missing', () => {
    expect(demoWeather(undefined, now)).toBeNull();
    expect(demoWeather('', now)).toBeNull();
    expect(demoWeather('hail', now)).toBeNull();
    expect(demoWeather('rain:huge', now)).toBeNull();
  });
});
