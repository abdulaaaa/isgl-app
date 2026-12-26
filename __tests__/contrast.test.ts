import { compositeOver, contrastRatio, relativeLuminance } from '../src/ui/theme/contrast';
import { dark, light, skyPalettes, type Palette } from '../src/ui/theme/palettes';
import { MOON_BEHIND_TEXT } from '../src/ui/sky/geometry';
import { applyWeatherToPalette } from '../src/ui/sky/weatherLook';

describe('contrast math', () => {
  it('computes luminance extremes', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 5);
  });
  it('black on white is 21', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
  });
  it('#777 on white is about 4.48', () => {
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  });
  it('supports 3-digit hex and rejects garbage', () => {
    expect(contrastRatio('#000', '#fff')).toBeCloseTo(21, 5);
    expect(() => relativeLuminance('nope')).toThrow();
  });
});

const all: Palette[] = [light, dark, ...Object.values(skyPalettes)];

describe('palette WCAG AA contrast', () => {
  it('covers 13 palettes', () => expect(all).toHaveLength(13));

  describe.each(all.map((p) => [p.name, p] as const))('%s', (_n, p) => {
    it.each(['ink', 'inkMuted', 'accent'] as const)('%s >= 4.5 on background and surface', (k) => {
      expect(contrastRatio(p[k], p.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p[k], p.surface)).toBeGreaterThanOrEqual(4.5);
    });
    it('inkFaint >= 3 on background', () => {
      expect(contrastRatio(p.inkFaint, p.background)).toBeGreaterThanOrEqual(3);
    });
    it('accentInk >= 4.5 on accent', () => {
      expect(contrastRatio(p.accentInk, p.accent)).toBeGreaterThanOrEqual(4.5);
    });
    it('ink >= 4.5 on skyBottom', () => {
      expect(contrastRatio(p.ink, p.skyBottom)).toBeGreaterThanOrEqual(4.5);
    });
    it('danger >= 4.5 on background and surface', () => {
      expect(contrastRatio(p.danger, p.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.danger, p.surface)).toBeGreaterThanOrEqual(4.5);
    });
    it.each(['ink', 'inkMuted'] as const)('%s >= 4.5 on surfaceMuted (pills, chips)', (k) => {
      expect(contrastRatio(p[k], p.surfaceMuted)).toBeGreaterThanOrEqual(4.5);
    });
    it('ink >= 4.5 on skyTop (large header title)', () => {
      expect(contrastRatio(p.ink, p.skyTop)).toBeGreaterThanOrEqual(4.5);
    });
    it('scheme matches luminance of background', () => {
      const lum = (c: string) => relativeLuminance(c);
      expect(lum(p.background) > 0.5).toBe(p.scheme === 'light');
    });
  });
});

describe('glass compositing', () => {
  it('composites translucent white over black to grey', () => {
    expect(compositeOver('#FFFFFF80', '#000000')).toBe('#808080');
    expect(compositeOver('#123456', '#FFFFFF')).toBe('#123456');
  });
});

describe('ink on glass over the sky', () => {
  describe.each(all.map((p) => [p.name, p] as const))('%s', (_n, p) => {
    // Glass can sit over any part of the sky gradient, so check both ends.
    it.each(['skyTop', 'skyBottom', 'background'] as const)(
      'ink and inkMuted >= 4.5 on glass and strong glass over %s',
      (under) => {
        for (const fill of [p.glass, p.glassStrong]) {
          const seen = compositeOver(fill, p[under]);
          expect(contrastRatio(p.ink, seen)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(p.inkMuted, seen)).toBeGreaterThanOrEqual(4.5);
        }
      },
    );
    it('accent >= 3 on strong glass (large countdown and markers)', () => {
      expect(
        contrastRatio(p.accent, compositeOver(p.glassStrong, p.skyBottom)),
      ).toBeGreaterThanOrEqual(3);
    });
  });
});

describe('text over the faint moon', () => {
  const alpha = Math.round(MOON_BEHIND_TEXT * 255)
    .toString(16)
    .padStart(2, '0');
  const nights = all.filter((p) => p.scheme === 'dark');
  it.each(nights.map((p) => [p.name, p] as const))('%s', (_n, p) => {
    for (const sky of [p.skyTop, p.skyBottom]) {
      const moon = compositeOver(p.moon + alpha, sky);
      for (const seen of [moon, compositeOver(p.glass, moon), compositeOver(p.glassStrong, moon)]) {
        expect(contrastRatio(p.ink, seen)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p.inkMuted, seen)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p.accent, seen)).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe('type scale', () => {
  it('has thin numerals backed by loaded font weights', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { type, fontMap, fontFamily } = require('../src/ui/theme/typography');
    expect(type.numeral.fontFamily).toBe(fontFamily.extralight);
    expect(type.numeralSmall.fontFamily).toBe(fontFamily.light);
    expect(Object.keys(fontMap)).toEqual(
      expect.arrayContaining([fontFamily.extralight, fontFamily.light]),
    );
  });
});

describe('weather-adjusted palettes keep contrast', () => {
  const conditions = [
    'clear',
    'partlyCloudy',
    'overcast',
    'fog',
    'drizzle',
    'rain',
    'snow',
    'thunder',
  ] as const;
  const cases = Object.values(skyPalettes).flatMap((p) =>
    conditions.map((c) => [`${p.name} ${c}`, p, c] as const),
  );
  it.each(cases)('%s', (_n, base, condition) => {
    const p = applyWeatherToPalette(base, {
      condition,
      intensity: 'heavy',
      freezing: false,
      cloudCover: 1,
      temperatureF: 30,
      isDay: true,
      observedAt: new Date(0),
    });
    for (const under of ['background', 'skyTop', 'skyBottom'] as const) {
      expect(contrastRatio(p.ink, p[under])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.inkMuted, p[under])).toBeGreaterThanOrEqual(4.5);
    }
    for (const under of ['skyTop', 'skyBottom'] as const) {
      for (const fill of [p.glass, p.glassStrong]) {
        const seen = compositeOver(fill, p[under]);
        expect(contrastRatio(p.ink, seen)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p.inkMuted, seen)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
