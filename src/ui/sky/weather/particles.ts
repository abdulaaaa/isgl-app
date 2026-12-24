import type { SharedValue } from 'react-native-reanimated';

export type ParticleKind = 'rain' | 'snow';
/** x0, y0 are fractions of the canvas (0..1). speed is whole fall cycles per clock loop. */
export type Particle = {
  x0: number;
  y0: number;
  speed: number;
  size: number;
  drift: number;
  phase: number;
  alpha: number;
};

export type LayerProps = {
  width: number;
  height: number;
  clock: SharedValue<number>;
  opacity: SharedValue<number> | number;
  intensity: number;
  still?: boolean;
};

/** The clock position used for a frozen, pleasant-looking frame. */
export const STILL_CLOCK = 0.37;

export const MAX_PARTICLES: Record<ParticleKind, number> = { rain: 140, snow: 90 };

export function particleCount(kind: ParticleKind, intensity: number): number {
  const i = Math.min(1, Math.max(0, intensity));
  return Math.round(MAX_PARTICLES[kind] * i);
}

export function intensityLevel(i: 'light' | 'moderate' | 'heavy'): number {
  return i === 'light' ? 0.35 : i === 'moderate' ? 0.65 : 1;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeParticles(kind: ParticleKind, count: number, seed: number): Particle[] {
  const rand = mulberry32(seed * 7919 + (kind === 'rain' ? 1 : 2));
  return Array.from({ length: count }, () => {
    const x0 = rand();
    const y0 = rand();
    const r = rand();
    const drift = rand();
    const phase = rand();
    const alpha = 0.35 + rand() * 0.65;
    return kind === 'rain'
      ? { x0, y0, speed: 150 + Math.floor(r * 100), size: 8 + r * 10, drift, phase, alpha }
      : { x0, y0, speed: 8 + Math.floor(r * 12), size: 1.2 + r * 2.4, drift, phase, alpha };
  });
}

/** Rain streaks lean this many canvas-widths over one full fall. */
export const RAIN_SLANT = 0.06;

function wrap(v: number, size: number): number {
  'worklet';
  const r = ((v % size) + size) % size;
  return r >= size ? 0 : r;
}

export function particlePosition(
  p: Particle,
  kind: ParticleKind,
  clock01: number,
  width: number,
  height: number,
): { x: number; y: number } {
  'worklet';
  const fall = (((p.y0 + clock01 * p.speed) % 1) + 1) % 1;
  const y = wrap(fall * height, height);
  if (kind === 'rain') {
    return { x: wrap(p.x0 * width + fall * RAIN_SLANT * width, width), y };
  }
  const swayCycles = Math.round(p.speed / 2) + 2;
  const sway = Math.sin(2 * Math.PI * (clock01 * swayCycles + p.phase)) * (0.015 + p.drift * 0.03);
  return { x: wrap((p.x0 + sway) * width, width), y };
}

const LOOP_S = 120;
const SLOT_S = 10;
const SLOT_JITTER_S = 2;

function hash(n: number): number {
  'worklet';
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Brief double flash in a few 10 s slots of the 120 s loop. A flash starts within the first 2 s of
 * its slot, so starts are at least 8 s apart (at most 12 per loop).
 */
export function lightningAlpha(clock01: number, seed: number): number {
  'worklet';
  const t = (((clock01 % 1) + 1) % 1) * LOOP_S;
  const slot = Math.floor(t / SLOT_S);
  if (hash(slot * 31 + seed * 7.7) > 0.55) return 0;
  const start = slot * SLOT_S + hash(slot * 17 + seed * 3.1) * SLOT_JITTER_S;
  const dt = t - start;
  if (dt < 0) return 0;
  if (dt < 0.12) return 0.85 * (1 - (dt / 0.12) * 0.4);
  if (dt >= 0.22 && dt < 0.42) return 0.55 * (1 - (dt - 0.22) / 0.2);
  return 0;
}
