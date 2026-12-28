// Shapes shared by the Skia sky (phones) and the canvas sky (web). No React and no Skia.
import { moonCraters, seededStars, type Star } from './geometry';
import { makeParticles, mulberry32, type Particle } from './weather/particles';

/** Low gentle hills across the bottom. */
export function hillsPath(w: number, h: number): string {
  const base = h * 0.8;
  return (
    `M 0 ${h} L 0 ${base} ` +
    `C ${w * 0.2} ${base - h * 0.05}, ${w * 0.4} ${base + h * 0.01}, ${w * 0.6} ${base - h * 0.02} ` +
    `S ${w * 0.9} ${base - h * 0.04}, ${w} ${base - h * 0.01} L ${w} ${h} Z`
  );
}

/** Faint band of eight-point stars (two overlapping squares) along the horizon. */
export function girihPath(w: number, y: number, size: number): string {
  const step = size * 1.6;
  const segs: string[] = [];
  const r = size / 2;
  for (let cx = step / 2; cx < w; cx += step) {
    const sq = (rot: number) => {
      const pts = [0, 1, 2, 3].map((i) => {
        const a = rot + (i * Math.PI) / 2;
        return `${(cx + Math.cos(a) * r).toFixed(2)} ${(y + Math.sin(a) * r).toFixed(2)}`;
      });
      return `M ${pts[0]} L ${pts[1]} L ${pts[2]} L ${pts[3]} Z`;
    };
    segs.push(sq(Math.PI / 4), sq(0));
  }
  return segs.join(' ');
}

export const CRATERS = moonCraters();
export const CRATER_INK = '#2a3042';
export const EARTHSHINE = '#9fb4d8';

export type Puff = { x: number; y: number; w: number; h: number; o: number; cycles: number };

/** More cover gives more clouds, each bigger and sitting lower. */
export function makeClouds(cover: number, seed = 21): Puff[] {
  const c = Math.min(1, Math.max(0, cover));
  const n = c <= 0 ? 0 : Math.round(2 + c * 7);
  const rand = mulberry32(seed);
  return Array.from({ length: n }, () => ({
    x: rand(),
    y: 0.05 + rand() * (0.18 + c * 0.22),
    w: 0.3 + rand() * 0.25 + c * 0.2,
    h: 0.07 + rand() * 0.05 + c * 0.05,
    o: 0.35 + rand() * 0.35,
    cycles: 1,
  }));
}

/** Left edge of a cloud, drifting across and wrapping round. */
export function cloudX(c: Puff, clock01: number, width: number): number {
  'worklet';
  const span = width * (1 + c.w);
  return ((((c.x * width + clock01 * c.cycles * span) % span) + span) % span) - c.w * width;
}

export const FOG_BANDS = [
  { y: 0.52, h: 0.14, cycles: 1, phase: 0, o: 0.5 },
  { y: 0.66, h: 0.16, cycles: 2, phase: 0.33, o: 0.42 },
  { y: 0.8, h: 0.18, cycles: 1, phase: 0.66, o: 0.55 },
] as const;

/** How far a fog band has swayed from its place. */
export function fogX(b: (typeof FOG_BANDS)[number], clock01: number, width: number): number {
  'worklet';
  return Math.sin(2 * Math.PI * (clock01 * b.cycles + b.phase)) * width * 0.08;
}

export const FOG_COLOR = '#e6ebf0';
export const LIGHTNING_COLOR = '#f4f7ff';
export const LIGHTNING_SEED = 3;

const STAR_COUNT = 40;
const STAR_SEED = 1437;

/** Stars twinkle in a few groups so only this many opacity values update per tick. */
const STAR_TWINKLE_GROUPS = 4;
const GROUP_CYCLES = [17, 23, 29, 31];
const GROUP_OFFSETS = [0, 0.27, 0.51, 0.78];

/** The stars, split into the groups that twinkle together. */
export function starGroups(width: number, height: number): Star[][] {
  const stars = seededStars(STAR_COUNT, STAR_SEED, width, height);
  return Array.from({ length: STAR_TWINKLE_GROUPS }, (_, g) =>
    stars.filter((_s, i) => i % STAR_TWINKLE_GROUPS === g),
  );
}

export function twinkle(group: number, clock01: number): number {
  'worklet';
  const cycles = GROUP_CYCLES[group] ?? 20;
  const offset = GROUP_OFFSETS[group] ?? 0;
  return 0.65 + 0.35 * Math.sin(2 * Math.PI * (clock01 * cycles + offset));
}

const SNOW_SIZES = 3;

/** Snowflakes in three sizes, each drawn with one stroke width. */
export function snowBuckets(count: number): { flakes: Particle[]; stroke: number }[] {
  const all = makeParticles('snow', count, 5);
  return Array.from({ length: SNOW_SIZES }, (_, b) => ({
    flakes: all.filter((_p, i) => i % SNOW_SIZES === b),
    stroke: 2 + b * 1.8,
  }));
}

export const rainDrops = (count: number) => makeParticles('rain', count, 11);
