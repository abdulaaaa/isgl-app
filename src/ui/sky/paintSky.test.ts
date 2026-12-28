import { light, dark, type Palette } from '../theme';
import type { Look, Scene } from './look';
import { interpolate } from './mix';
import { createPainter, isCalm, type Frame } from './paintSky';
import { createSky, type SkyView } from './skyCanvas';

/** A canvas that writes down what was drawn on it, with the opacity and colour at the time. */
function fakeCanvas() {
  const ops: { op: string; alpha: number; fill: unknown; args: unknown[] }[] = [];
  const state: Record<string, unknown> = { globalAlpha: 1 };
  const ctx = new Proxy(state, {
    get: (t, k: string) => {
      if (k in t) return t[k];
      if (k.startsWith('create')) return () => ({ addColorStop: () => {} });
      return (...args: unknown[]) =>
        void ops.push({ op: k, alpha: t.globalAlpha as number, fill: t.fillStyle, args });
    },
  });
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  const count = (op: string) => ops.filter((o) => o.op === op).length;
  return {
    ops,
    count,
    ctx: ctx as unknown as CanvasRenderingContext2D,
    canvas: canvas as unknown as HTMLCanvasElement,
  };
}

const look = (over: Partial<Look> = {}): Look => ({
  palette: light,
  stars: 0,
  sun: 0,
  moon: 0,
  cover: 0,
  tone: 'light',
  rain: 0,
  snow: 0,
  fog: 0,
  lightning: 0,
  ...over,
});
const sceneOf = (l: Look): Scene => ({
  look: l,
  sun: { x: 100, y: 80 },
  moon: { x: 300, y: 80 },
  radius: 60,
  moonRadius: 20,
});
const frameOf = (to: Look, over: Partial<Frame> = {}): Frame => ({
  width: 400,
  height: 300,
  scene: sceneOf(to),
  moon: { illumination: 0.3, waxing: true },
  from: to,
  fade: 1,
  clock: 0.2,
  still: false,
  ...over,
});
const drawn = (to: Look, over?: Partial<Frame>) => {
  const screen = fakeCanvas();
  createPainter(() => fakeCanvas().canvas)(screen.ctx, frameOf(to, over));
  return screen;
};

(globalThis as { Path2D?: unknown }).Path2D = class {
  constructor(readonly d: string) {}
};

describe('interpolate', () => {
  it('goes from one colour to the other, with an opacity', () => {
    expect(interpolate('#000000', '#ff8000', 0)).toBe('rgba(0, 0, 0, 1)');
    expect(interpolate('#000000', '#ff8000', 0.5, 0.2)).toBe('rgba(128, 64, 0, 0.2)');
    expect(interpolate('#000000', '#ff8000', 1)).toBe('rgba(255, 128, 0, 1)');
  });
});

describe('painting', () => {
  const plain = drawn(look()).ops.length;

  it('draws only the sky and the land when nothing is up', () => {
    const s = drawn(look());
    expect(s.count('fillRect')).toBe(2);
    expect(s.count('drawImage')).toBe(0);
    expect(s.count('arc')).toBe(0);
  });

  it.each(['stars', 'sun', 'moon', 'cover', 'fog', 'rain', 'snow'] as const)(
    'draws %s when the look has it',
    (k) => expect(drawn(look({ [k]: 1 })).ops.length).toBeGreaterThan(plain),
  );

  it('blurs clouds once, then only moves them', () => {
    const screen = fakeCanvas();
    const made: ReturnType<typeof fakeCanvas>[] = [];
    const paint = createPainter(() => {
      made.push(fakeCanvas());
      return made[made.length - 1]!.canvas;
    });
    const cloudy = look({ cover: 1 });
    paint(screen.ctx, frameOf(cloudy, { clock: 0.2 }));
    const first = screen.ops.filter((o) => o.op === 'drawImage').map((o) => o.args[1]);
    screen.ops.length = 0;
    paint(screen.ctx, frameOf(cloudy, { clock: 0.3 }));
    const second = screen.ops.filter((o) => o.op === 'drawImage').map((o) => o.args[1]);
    expect(first).toHaveLength(9);
    expect(made).toHaveLength(9);
    expect(second).not.toEqual(first);
  });

  it('fades a layer with the change of look', () => {
    const at = (fade: number) =>
      drawn(look(), { from: look({ cover: 0.5 }), fade }).ops.find((o) => o.op === 'drawImage');
    expect(at(0.25)?.alpha).toBeCloseTo(0.75);
    expect(at(1)).toBeUndefined();
  });

  it('never flashes when kept still', () => {
    const storm = look({ lightning: 1 });
    const flashes = (still: boolean) =>
      Array.from({ length: 1200 }, (_, i) =>
        drawn(storm, { still, clock: i / 1200 }).count('fillRect'),
      ).filter((n) => n > 2).length;
    expect(flashes(false)).toBeGreaterThan(0);
    expect(flashes(true)).toBe(0);
  });

  it('knows which looks need no animation', () => {
    expect(isCalm(look({ sun: 1, moon: 1 }))).toBe(true);
    expect(isCalm(look({ cover: 0.3 }))).toBe(false);
  });
});

describe('the canvas on the page', () => {
  let frames: ((t: number) => void)[] = [];
  const run = (t: number) => {
    const due = frames;
    frames = [];
    due.forEach((f) => f(t));
  };
  const g = globalThis as Record<string, unknown>;
  const saved = {
    raf: g.requestAnimationFrame,
    caf: g.cancelAnimationFrame,
    doc: g.document,
    ratio: window.devicePixelRatio,
  };
  beforeEach(() => {
    frames = [];
    g.requestAnimationFrame = (f: (t: number) => void) => frames.push(f);
    g.cancelAnimationFrame = () => void (frames = []);
    g.document = { createElement: () => fakeCanvas().canvas };
    Object.assign(window, { devicePixelRatio: 3 });
  });
  afterEach(() => {
    g.requestAnimationFrame = saved.raf;
    g.cancelAnimationFrame = saved.caf;
    g.document = saved.doc;
    Object.assign(window, { devicePixelRatio: saved.ratio });
  });

  const view = (l: Look, over: Partial<SkyView> = {}): SkyView => ({
    width: 400,
    height: 300,
    still: false,
    moon: { illumination: 0.3, waxing: true },
    scene: sceneOf(l),
    ...over,
  });
  const other = (palette: Palette) => look({ palette });

  it('draws at once, no sharper than twice the screen size', () => {
    const c = fakeCanvas();
    createSky(c.canvas, 1000).show(view(look()));
    expect(c.count('fillRect')).toBe(2);
    expect([c.canvas.width, c.canvas.height]).toEqual([800, 600]);
  });

  it('stays idle when nothing moves or motion is reduced', () => {
    createSky(fakeCanvas().canvas, 1000).show(view(look({ sun: 1 })));
    createSky(fakeCanvas().canvas, 1000).show(view(look({ rain: 1 }), { still: true }));
    expect(frames).toHaveLength(0);
  });

  it('draws moving weather about 20 times a second, until stopped', () => {
    const c = fakeCanvas();
    const sky = createSky(c.canvas, 1000);
    sky.show(view(look({ snow: 1 })));
    c.ops.length = 0;
    for (let t = 1000; t < 2000; t += 1000 / 60) run(t);
    const draws = c.count('fillRect') / 2;
    expect(draws).toBeGreaterThanOrEqual(14);
    expect(draws).toBeLessThanOrEqual(21);
    sky.stop();
    expect(frames).toHaveLength(0);
  });

  it('fades to a new look and then rests; without motion it changes at once', () => {
    const c = fakeCanvas();
    const sky = createSky(c.canvas, 1000);
    sky.show(view(other(light)));
    sky.show(view(other(dark)));
    expect(frames).toHaveLength(1);
    for (let t = 0; t <= 1200; t += 100) run(t);
    expect(frames).toHaveLength(0);

    sky.show(view(other(light), { still: true }));
    expect(frames).toHaveLength(0);
  });

  it('keeps one animation when shown again', () => {
    const sky = createSky(fakeCanvas().canvas, 1000);
    sky.show(view(look({ rain: 1 })));
    sky.show(view(look({ rain: 1 }), { width: 500 }));
    expect(frames).toHaveLength(1);
  });
});
