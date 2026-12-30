import { skyPalettes, type SkyPhase } from '../theme';
import { COLORS, LOOKS } from './colors';
import { skylineHeight, skylineLayers, type SkylineOptions } from './drawing';

const layersOf = (o: Partial<SkylineOptions> = {}) =>
  skylineLayers({
    phase: 'midday',
    snow: false,
    moon: null,
    width: 390,
    below: 92,
    cars: 1,
    crowd: 'full',
    ...o,
  });
const draw = (o: Partial<SkylineOptions> = {}) =>
  layersOf(o)
    .map((l) => l.svg)
    .join('');
const box = (svg: string) => /viewBox="([^"]+)"/.exec(svg)![1]!.split(' ').map(Number);

describe('skylineLayers', () => {
  it.each(Object.keys(skyPalettes) as SkyPhase[])('draws complete, small markup at %s', (phase) => {
    for (const snow of [true, false]) {
      const svg = draw({ phase, snow, moon: { path: 'M 0 -13 Z', color: '#F1F3F9' } });
      expect(svg).toMatch(/^<svg .*<\/svg>$/);
      expect(svg).not.toMatch(/undefined|NaN|null/);
      // It is redrawn on phones, so it has to stay a small, simple picture.
      expect(svg.length).toBeLessThan(45_000);
      expect(svg.match(/<(path|circle)/g)!.length).toBeLessThan(310);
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

  it('leaves out neighbours a phone has no room for', () => {
    const shapes = (svg: string) => svg.match(/<(path|circle)/g)!.length;
    const wide = draw({ phase: 'night', width: 1440 });
    expect(shapes(draw({ phase: 'night' }))).toBeLessThan(shapes(wide) - 20);
  });

  // The cars differ every time, so one layout says little: this holds for the fullest of many.
  it.each([
    ['a phone', 390, 310, 45_000],
    ['a wide window', 1440, 460, 63_000],
  ])('stays small on %s wherever the cars are', (_, width, shapes, length) => {
    for (let cars = 0; cars < 150; cars++) {
      const svg = draw({ phase: 'night', snow: cars % 2 === 0, width, cars });
      expect(svg.match(/<(path|circle)/g)!.length).toBeLessThan(shapes);
      expect(svg.length).toBeLessThan(length);
    }
  });

  it('shades the building in every light, with every gradient it uses defined', () => {
    for (const phase of ['midday', 'sunset', 'night'] as const) {
      const svg = draw({ phase });
      const used = [...svg.matchAll(/url\(#(\w+)\)/g)].map((m) => m[1]!);
      expect(used).toEqual(expect.arrayContaining(['wall', 'dome']));
      for (const id of used) expect(svg).toContain(`id="${id}"`);
    }
  });

  it('keeps the far campus and the trees apart from the masjid, so they can move', () => {
    const layers = layersOf();
    expect(layers.map((l) => l.key)).toEqual([
      'far',
      'masjid',
      'treesBehind',
      'front',
      'treesFront',
    ]);
    for (const l of layers) {
      expect(l.ground !== undefined).toBe(l.key.startsWith('trees'));
      if (l.ground !== undefined) expect(l.ground).toBeLessThan(l.height);
    }
  });

  it('shows the Bell Tower only to the east, on windows wide enough to reach it', () => {
    const far = (width: number) => layersOf({ width })[0]!.svg;
    expect(far(390)).not.toContain('M642 75L648 62');
    expect(far(1440)).toContain('M642 75L648 62');
  });

  it('has yellow curbs, parking signs and a stop sign in every light, on phones and wide windows', () => {
    for (const phase of ['midday', 'sunset', 'night'] as const) {
      for (const width of [390, 1440]) {
        const svg = layersOf({ phase, width }).find((l) => l.key === 'front')!.svg;
        const { stop, parking, lane } = COLORS[LOOKS[phase]];
        expect(svg.split(`fill="${stop}"`)).toHaveLength(2);
        const signs = new RegExp(`<path d="([^"]+)" fill="${parking}"`).exec(svg)![1]!;
        expect(signs.match(/M/g)).toHaveLength(5);
        // Both sides of both ways in.
        const curb = new RegExp(`<path d="([^"]+)" fill="${lane}" stroke=`);
        expect(curb.exec(svg)![1]!.match(/M/g)).toHaveLength(4);
      }
    }
  });

  it('stands the stop sign on the real corner when the window shows it', () => {
    const stopAt = (width: number) =>
      Number(
        new RegExp(`<path d="M([-\\d.]+) [^"]*" fill="${COLORS.day.stop}"`).exec(
          draw({ width }),
        )![1],
      );
    expect(stopAt(390)).toBeGreaterThan(0);
    expect(stopAt(1440)).toBeLessThan(-80);
  });

  it('has a leafy tree by the corner and a blossom tree by the gazebo, both bare in snow', () => {
    for (const phase of ['midday', 'sunset', 'night'] as const) {
      const { bark, tree, blossom } = COLORS[LOOKS[phase]];
      const part = (key: string, snow: boolean) =>
        layersOf({ phase, snow }).find((l) => l.key === key)!.svg;
      for (const [key, leaf] of [
        ['front', tree],
        ['treesBehind', blossom],
        ['treesFront', tree],
      ] as const) {
        expect(part(key, false)).toContain(leaf);
        expect(part(key, true)).not.toContain(leaf);
        expect(part(key, true)).toContain(bark);
      }
    }
  });

  it('draws every tree as a few puffs, none cut off by its layer', () => {
    const { tree, blossom } = COLORS.day;
    const crowns = layersOf().flatMap(({ svg }) =>
      [...svg.matchAll(new RegExp(`<path d="([^"]+)" fill="(?:${tree}|${blossom})"`, 'g'))].map(
        ([, d]) =>
          [...d!.matchAll(/M[-\d.]+ ([\d.]+)a[\d.]+ [\d.]+ 0 0 1 [\d.]+ -([\d.]+)a([\d.]+)/g)].map(
            // The middle bump rises about 0.6 of its radius above that.
            ([, y, up, bump]) => Number(y) - Number(up) - 0.6 * Number(bump) - box(svg)[1]!,
          ),
      ),
    );
    expect(crowns.map((puffs) => puffs.length).sort()).toEqual([3, 5, 5]);
    for (const room of crowns.flat()) expect(room).toBeGreaterThan(1);
  });

  it('changes when it snows', () => {
    expect(draw({ snow: true })).not.toBe(draw());
  });

  it.each([320, 390, 768, 1440])(
    'fills a %i px window without stretching the building',
    (width) => {
      const height = skylineHeight(width, 92);
      const layers = layersOf({ width });
      for (const l of layers) {
        const [lx, ly, lw, lh] = box(l.svg);
        // Every layer lines up with the others, at the same scale.
        expect(lx! + lw! / 2).toBeCloseTo(220, 5);
        expect(lw! / lh!).toBeCloseTo(width / l.height, 5);
        expect(l.top / l.height).toBeCloseTo(ly! / lh!, 5);
        expect(l.top + l.height).toBeLessThanOrEqual(height + 0.001);
      }
      const [x, y, w, h] = box(layers.find((l) => l.key === 'masjid')!.svg);
      expect(y).toBe(0);
      expect(w! / h!).toBeCloseTo(width / height, 5);
      // The building and both ways in (4 to 436 across) are always inside the picture, and centred.
      expect(x!).toBeLessThanOrEqual(0);
      expect(x! + w!).toBeGreaterThanOrEqual(440 - 0.001);
      expect(x! + w! / 2).toBeCloseTo(220, 5);
    },
  );
});
