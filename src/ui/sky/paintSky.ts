// Draws the sky on a browser canvas. The web's counterpart of Sky.tsx: same shapes, no engine to
// download. Blurred layers (clouds, fog) are drawn once into small pictures and then only moved.
import { CANVAS_OPTIONS, interpolate, solid } from './mix';
import { moonTerminator } from './geometry';
import { CLOUD_TONES, RAIN_COLOR, SNOW_COLOR, type Look, type Scene } from './look';
import {
  cloudX,
  CRATER_INK,
  CRATERS,
  EARTHSHINE,
  FOG_BANDS,
  FOG_COLOR,
  fogX,
  girihPath,
  hillsPath,
  LIGHTNING_COLOR,
  LIGHTNING_SEED,
  makeClouds,
  rainDrops,
  snowBuckets,
  starGroups,
  twinkle,
} from './shapes';
import {
  lightningAlpha,
  particleCount,
  particlePosition,
  RAIN_SLANT,
  STILL_CLOCK,
} from './weather/particles';

type Ctx = CanvasRenderingContext2D;
export type Size = { width: number; height: number };
export type Frame = Size & {
  scene: Scene;
  moon: { illumination: number; waxing: boolean };
  /** The look before the current change, and how far the change has come (0..1). */
  from: Look;
  fade: number;
  /** Place in the sky's loop (0..1). */
  clock: number;
  still: boolean;
};

const TAU = Math.PI * 2;
const CLOUD_BLUR = 12;
const FOG_BLUR = 18;
/** Blurred pictures hold no detail, so they are stored small and stretched. */
const CLOUD_SCALE = 0.5;
const FOG_SCALE = 0.25;

type Sprite = { image: HTMLCanvasElement; pad: number; w: number; h: number };
type Oval = { x: number; y: number; w: number; h: number };

/**
 * Soft ovals. Safari has no canvas blur filter, but a shadow is a blur everywhere: the ovals are
 * drawn out of sight and only their shadows land in the picture.
 */
function softOvals(
  newCanvas: () => HTMLCanvasElement,
  ovals: Oval[],
  w: number,
  h: number,
  blur: number,
  scale: number,
  color: string,
  alpha: number,
): Sprite | null {
  const pad = blur * 3;
  const image = newCanvas();
  image.width = Math.max(1, Math.ceil((w + pad * 2) * scale));
  image.height = Math.max(1, Math.ceil((h + pad * 2) * scale));
  const ctx = image.getContext('2d', CANVAS_OPTIONS);
  if (!ctx) return null;
  const away = image.width + 10;
  ctx.shadowColor = solid(color, alpha); // Each oval on its own, so overlaps are denser.
  ctx.shadowBlur = blur * 2 * scale; // A shadow's blur is twice its standard deviation.
  ctx.shadowOffsetX = away;
  ctx.fillStyle = solid(color);
  for (const o of ovals) {
    ctx.beginPath();
    ctx.ellipse(
      (pad + o.x + o.w / 2) * scale - away,
      (pad + o.y + o.h / 2) * scale,
      (o.w / 2) * scale,
      (o.h / 2) * scale,
      0,
      0,
      TAU,
    );
    ctx.fill();
  }
  return { image, pad, w: w + pad * 2, h: h + pad * 2 };
}

const drawSprite = (ctx: Ctx, s: Sprite, x: number, y: number) =>
  ctx.drawImage(s.image, x - s.pad, y - s.pad, s.w, s.h);

/** Remembers the last value made, until its key changes. */
function remember<T>() {
  let key = '';
  let value: T;
  return (k: string, make: () => T): T => {
    if (k !== key) {
      value = make();
      key = k;
    }
    return value;
  };
}

/** True when nothing in this look moves, so one frame is enough. */
export const isCalm = (l: Look) =>
  !(l.stars || l.cover || l.rain || l.snow || l.fog || l.lightning);

export function createPainter(newCanvas: () => HTMLCanvasElement) {
  const clouds =
    remember<{ y: number; c: ReturnType<typeof makeClouds>[number]; s: Sprite | null }[]>();
  const fog = remember<(Sprite | null)[]>();
  const stars = remember<ReturnType<typeof starGroups>>();
  const rain = remember<ReturnType<typeof rainDrops>>();
  const snow = remember<ReturnType<typeof snowBuckets>>();
  const land = remember<{ hills: Path2D; girih: Path2D }>();

  return function paint(ctx: Ctx, f: Frame): void {
    const { width: w, height: h, scene, from, fade, clock } = f;
    const to = scene.look;
    const size = `${w}x${h}`;
    const drift = f.still ? STILL_CLOCK : clock;
    const mix = (a: number, b: number) => a + (b - a) * fade;
    const color = (pick: (l: Look) => string, alpha = 1) =>
      interpolate(pick(from), pick(to), fade, alpha);
    /** How present a layer is, and its strength, which it keeps while it fades out. */
    const layer = (k: 'cover' | 'fog' | 'rain' | 'snow' | 'lightning') => ({
      on: mix(from[k] > 0 ? 1 : 0, to[k] > 0 ? 1 : 0),
      level: to[k] || from[k],
    });
    const circle = (x: number, y: number, r: number) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
    };
    const time = to.palette.scheme === 'dark' ? 'night' : 'day';

    ctx.globalAlpha = 1;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(
      0,
      color((l) => l.palette.skyTop),
    );
    sky.addColorStop(
      1,
      color((l) => l.palette.skyBottom),
    );
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const starLevel = mix(from.stars, to.stars);
    if (starLevel > 0) {
      ctx.fillStyle = color((l) => l.palette.star);
      stars(size, () => starGroups(w, h)).forEach((group, g) => {
        const level = starLevel * twinkle(g, clock);
        for (const s of group) {
          ctx.globalAlpha = level * s.base;
          circle(s.x, s.y, s.r);
          ctx.fill();
        }
      });
    }

    const cover = layer('cover');
    if (cover.on > 0) {
      const tone = CLOUD_TONES[time][(to.cover > 0 ? to : from).tone];
      const made = clouds(`${size} ${cover.level} ${tone}`, () =>
        makeClouds(cover.level).map((c) => {
          const cw = c.w * w;
          const ch = c.h * h;
          const ovals = [
            { x: 0, y: ch * 0.5, w: cw, h: ch },
            { x: cw * 0.2, y: 0, w: cw * 0.5, h: ch },
            { x: cw * 0.45, y: ch * 0.25, w: cw * 0.45, h: ch * 0.9 },
          ];
          const s = softOvals(newCanvas, ovals, cw, ch * 1.5, CLOUD_BLUR, CLOUD_SCALE, tone, c.o);
          return { y: c.y * h - ch * 0.5, c, s };
        }),
      );
      for (const { y, c, s } of made) {
        ctx.globalAlpha = cover.on;
        if (s) drawSprite(ctx, s, cloudX(c, drift, w), y);
      }
    }

    const sun = mix(from.sun, to.sun);
    if (sun > 0) {
      const { x, y } = scene.sun;
      const r = scene.radius;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.8);
      glow.addColorStop(
        0,
        color((l) => l.palette.sun, 0x55 / 255),
      );
      glow.addColorStop(
        1,
        color((l) => l.palette.sun, 0),
      );
      ctx.globalAlpha = sun;
      ctx.fillStyle = glow;
      circle(x, y, r * 2.8);
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle = color((l) => l.palette.sun);
      ctx.lineWidth = 1;
      for (const [size, alpha] of [
        [1.9, 0.2],
        [1.4, 0.3],
      ] as const) {
        ctx.globalAlpha = sun * alpha;
        circle(x, y, r * size);
        ctx.stroke();
      }
      ctx.globalAlpha = sun * 0.85;
      circle(x, y, r);
      ctx.fill();
    }

    const moon = mix(from.moon, to.moon);
    if (moon > 0)
      paintMoon(
        ctx,
        f,
        moon,
        color((l) => l.palette.moon),
        circle,
      );

    const mist = layer('fog');
    if (mist.on > 0) {
      const bands = fog(size, () =>
        FOG_BANDS.map((b) =>
          softOvals(
            newCanvas,
            [{ x: 0, y: 0, w: w * 1.4, h: b.h * h }],
            w * 1.4,
            b.h * h,
            FOG_BLUR,
            FOG_SCALE,
            FOG_COLOR,
            b.o,
          ),
        ),
      );
      FOG_BANDS.forEach((b, i) => {
        ctx.globalAlpha = mist.on * Math.min(1, mist.level);
        const s = bands[i];
        if (s) drawSprite(ctx, s, fogX(b, drift, w) - w * 0.2, b.y * h);
      });
    }

    ctx.lineCap = 'round';
    const wet = layer('rain');
    if (wet.on > 0) {
      const count = particleCount('rain', wet.level);
      ctx.beginPath();
      for (const p of rain(String(count), () => rainDrops(count))) {
        const { x, y } = particlePosition(p, 'rain', drift, w, h);
        ctx.moveTo(x, y);
        ctx.lineTo(x + p.size * RAIN_SLANT * 3, y + p.size);
      }
      ctx.globalAlpha = wet.on * 0.6;
      ctx.strokeStyle = solid(RAIN_COLOR[time]);
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    const flakes = layer('snow');
    if (flakes.on > 0) {
      const count = particleCount('snow', flakes.level);
      ctx.globalAlpha = flakes.on;
      ctx.strokeStyle = solid(SNOW_COLOR[time]);
      for (const b of snow(String(count), () => snowBuckets(count))) {
        ctx.beginPath();
        for (const p of b.flakes) {
          const { x, y } = particlePosition(p, 'snow', drift, w, h);
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + 0.01);
        }
        ctx.lineWidth = b.stroke;
        ctx.stroke();
      }
    }
    ctx.lineCap = 'butt';

    const storm = layer('lightning');
    const flash = f.still
      ? 0
      : lightningAlpha(clock, LIGHTNING_SEED) * storm.on * Math.min(1, storm.level);
    if (flash > 0) {
      ctx.globalAlpha = flash;
      ctx.fillStyle = solid(LIGHTNING_COLOR);
      ctx.fillRect(0, 0, w, h);
    }

    // The sky fades into the page, behind low hills and a faint band of eight-point stars.
    const { hills, girih } = land(size, () => ({
      hills: new Path2D(hillsPath(w, h)),
      girih: new Path2D(girihPath(w, h * 0.8 + 10, 10)),
    }));
    const ground = ctx.createLinearGradient(0, h * 0.55, 0, h);
    ground.addColorStop(
      0,
      color((l) => l.palette.background, 0),
    );
    ground.addColorStop(
      1,
      color((l) => l.palette.background),
    );
    ctx.globalAlpha = 1;
    ctx.fillStyle = ground;
    ctx.fillRect(0, h * 0.55, w, h * 0.45);
    ctx.strokeStyle = color((l) => l.palette.ink);
    ctx.globalAlpha = 0.06;
    ctx.lineWidth = 0.75;
    ctx.stroke(girih);
    ctx.globalAlpha = 1;
    ctx.fillStyle = color((l) => l.palette.background);
    ctx.fill(hills);
    ctx.globalAlpha = 0.1;
    ctx.lineWidth = 1;
    ctx.stroke(hills);
    ctx.globalAlpha = 1;
  };
}

/** Halo, earthshine disc, and the lit region with its craters. */
function paintMoon(
  ctx: Ctx,
  { scene, moon }: Frame,
  level: number,
  color: string,
  circle: (x: number, y: number, r: number) => void,
): void {
  const r = scene.moonRadius;
  const k = Math.min(1, Math.max(0, moon.illumination));
  const dot = (x: number, y: number, radius: number, alpha: number) => {
    ctx.globalAlpha = level * alpha;
    circle(x, y, radius);
    ctx.fill();
  };
  const craters = (alpha: number) => {
    ctx.fillStyle = solid(CRATER_INK);
    for (const c of CRATERS) dot(c.x * r, c.y * r, c.r * r, alpha * c.shade);
  };
  ctx.save();
  ctx.translate(scene.moon.x, scene.moon.y);
  ctx.fillStyle = color;
  dot(0, 0, r * 3, 0.025 + 0.03 * k);
  dot(0, 0, r * 2.2, 0.03 + 0.04 * k);
  dot(0, 0, r * 1.5, 0.04 + 0.06 * k);
  ctx.fillStyle = solid(EARTHSHINE);
  dot(0, 0, r, 0.13);
  craters(0.05); // They all lie inside the disc, so it needs no clip.
  const { path } = moonTerminator(k, moon.waxing, r);
  if (path) {
    const lit = new Path2D(path);
    ctx.globalAlpha = level * 0.92;
    ctx.fillStyle = color;
    ctx.fill(lit);
    ctx.clip(lit);
    craters(0.22);
  }
  ctx.restore();
}
