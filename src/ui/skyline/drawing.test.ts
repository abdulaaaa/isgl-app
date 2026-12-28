import { skyPalettes, type SkyPhase } from '../theme';
import { skylineHeight, skylineSvg, type SkylineOptions } from './drawing';

const draw = (o: Partial<SkylineOptions> = {}) =>
  skylineSvg({ phase: 'midday', snow: false, moon: null, width: 390, below: 92, ...o });
const box = (svg: string) => /viewBox="([^"]+)"/.exec(svg)![1]!.split(' ').map(Number);

describe('skylineSvg', () => {
  it.each(Object.keys(skyPalettes) as SkyPhase[])('draws complete, small markup at %s', (phase) => {
    for (const snow of [true, false]) {
      const svg = draw({ phase, snow, moon: { path: 'M 0 -13 Z', color: '#F1F3F9' } });
      expect(svg).toMatch(/^<svg .*<\/svg>$/);
      expect(svg).not.toMatch(/undefined|NaN|null/);
      // It is redrawn on phones, so it has to stay a small, simple picture.
      expect(svg.length).toBeLessThan(22_000);
      expect(svg.match(/<(path|circle)/g)!.length).toBeLessThan(140);
    }
  });

  it('lights the lamps after dark and not by day', () => {
    expect(draw()).not.toContain('url(#glow)');
    expect(draw({ phase: 'night' })).toContain('url(#glow)');
    expect(draw({ phase: 'sunset' })).toContain('url(#glow)');
  });

  it('draws the moon only when asked', () => {
    const moon = { path: 'M 0 -13 A 1 1 Z', color: '#F1F3F9' };
    expect(draw({ phase: 'night', moon })).toContain(moon.path);
    expect(draw({ phase: 'night' })).not.toContain(moon.path);
  });

  it('leaves out neighbours a phone has no room for, and stays small with all of them', () => {
    const shapes = (svg: string) => svg.match(/<(path|circle)/g)!.length;
    const wide = draw({ phase: 'night', width: 1440 });
    expect(shapes(draw({ phase: 'night' }))).toBeLessThan(shapes(wide) - 20);
    expect(shapes(wide)).toBeLessThan(170);
    expect(wide.length).toBeLessThan(25_000);
  });

  it('shades the building in every light, with every gradient it uses defined', () => {
    for (const phase of ['midday', 'sunset', 'night'] as const) {
      const svg = draw({ phase });
      const used = [...svg.matchAll(/url\(#(\w+)\)/g)].map((m) => m[1]!);
      expect(used).toEqual(expect.arrayContaining(['wall', 'dome']));
      for (const id of used) expect(svg).toContain(`id="${id}"`);
    }
  });

  it('changes when it snows', () => {
    expect(draw({ snow: true })).not.toBe(draw());
  });

  it.each([320, 390, 768, 1440])(
    'fills a %i px window without stretching the building',
    (width) => {
      const height = skylineHeight(width, 92);
      const [x, y, w, h] = box(draw({ width }));
      expect(y).toBe(0);
      expect(w! / h!).toBeCloseTo(width / height, 5);
      // The building (4 to 381 across) is always inside the picture, and centred.
      expect(x!).toBeLessThanOrEqual(0);
      expect(x! + w!).toBeGreaterThanOrEqual(390 - 0.001);
      expect(x! + w! / 2).toBeCloseTo(195, 5);
    },
  );
});
