import { shouldPersistQuery } from './persist';
import { fetchWeather, parseWeather, WEATHER_QUERY_KEY, weatherUrl } from './weatherSource';

const good = {
  current: {
    time: '2026-12-23T08:15',
    temperature_2m: 28.4,
    weather_code: 73,
    cloud_cover: 90,
    is_day: 1,
  },
};

describe('weatherUrl', () => {
  it('targets Open-Meteo with the needed params', () => {
    const u = new URL(weatherUrl(40.4, -86.9));
    expect(u.hostname).toBe('api.open-meteo.com');
    expect(u.searchParams.get('latitude')).toBe('40.4');
    expect(u.searchParams.get('longitude')).toBe('-86.9');
    expect(u.searchParams.get('current')).toBe('temperature_2m,weather_code,cloud_cover,is_day');
    expect(u.searchParams.get('temperature_unit')).toBe('fahrenheit');
    expect(u.searchParams.get('timezone')).toBe('auto');
  });
});

describe('parseWeather', () => {
  it('parses a valid response', () => {
    const w = parseWeather(good);
    expect(w).toMatchObject({
      condition: 'snow',
      intensity: 'moderate',
      freezing: false,
      cloudCover: 0.9,
      temperatureF: 28.4,
      isDay: true,
    });
    expect(w.observedAt).toBeInstanceOf(Date);
  });
  it.each([
    null,
    {},
    { current: {} },
    { current: { ...good.current, weather_code: 'x' } },
    { current: { ...good.current, temperature_2m: null } },
  ])('rejects malformed %j', (bad) => {
    expect(() => parseWeather(bad)).toThrow();
  });
});

describe('fetchWeather', () => {
  it('fetches and parses', async () => {
    const f = jest.fn().mockResolvedValue({ ok: true, json: async () => good });
    const w = await fetchWeather(f as unknown as typeof fetch);
    expect(w.condition).toBe('snow');
    expect(f.mock.calls[0][0]).toContain('open-meteo.com');
  });
  it('throws on HTTP error', async () => {
    const f = jest.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    await expect(fetchWeather(f as unknown as typeof fetch)).rejects.toThrow();
  });
});

describe('persistence', () => {
  it('never persists the weather query', () => {
    expect(shouldPersistQuery({ queryKey: WEATHER_QUERY_KEY, state: { status: 'success' } })).toBe(
      false,
    );
  });
});
