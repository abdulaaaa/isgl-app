/** Pure geometry helpers for the sky. No React, no Skia. */

export type Point = { x: number; y: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Where the horizon sits, and the highest the sun/moon climb, as fractions of height. */
const HORIZON_Y = 0.78;
const PEAK_Y = 0.2;
const MAX_ALT = 70;

function altitudeToY(altitudeDeg: number, h: number): number {
  const horizon = h * HORIZON_Y;
  const peak = h * PEAK_Y;
  // Below the horizon keep sinking (up to 20 degrees) so it slides out of view.
  const frac =
    altitudeDeg >= 0 ? clamp(altitudeDeg / MAX_ALT, 0, 1) : clamp(altitudeDeg / MAX_ALT, -0.3, 0);
  return horizon - frac * (horizon - peak);
}

/** Sun centre: left to right with dayProgress, height from altitude. */
export function sunPosition(
  dayProgress: number | null,
  altitudeDeg: number,
  w: number,
  h: number,
): Point {
  const x = dayProgress == null ? w / 2 : w * (0.1 + 0.8 * clamp(dayProgress, 0, 1));
  return { x, y: altitudeToY(altitudeDeg, h) };
}

/** Moon centre: fixed lane on the right, height from altitude. */
export function moonPosition(altitudeDeg: number, w: number, h: number): Point {
  return { x: w * 0.74, y: altitudeToY(altitudeDeg, h) };
}

/**
 * How strongly the moon shows behind pages of text. It stays put while text scrolls over it, and
 * at full strength it is as bright as the text. __tests__/contrast.test.ts checks this level.
 */
export const MOON_BEHIND_TEXT = 0.045;

/** The moon's glow reaches this many times its radius. */
export const MOON_GLOW = 3;

/** Empty space on a page, measured from the top of the page. */
export type MoonGap = { top: number; height: number };

/**
 * Where the moon goes so that it never covers text:
 * - beside: the window is wide enough for the moon and its glow to clear the text column. It
 *   follows its altitude.
 * - gap: in the space a page left for it. It scrolls with that page.
 * - behind: nowhere is free, so it is faint.
 */
export function placeMoon(
  altitudeDeg: number,
  radius: number,
  w: number,
  h: number,
  columnWidth: number,
  gap: MoonGap | null,
): Point & { where: 'beside' | 'gap' | 'behind' } {
  const free = moonPosition(altitudeDeg, w, h);
  const besideX = Math.max(free.x, (w + columnWidth) / 2 + radius * MOON_GLOW);
  if (besideX + radius <= w) return { x: besideX, y: free.y, where: 'beside' };
  if (gap && gap.height >= radius * 2 + 8) {
    return { x: free.x, y: gap.top + gap.height / 2, where: 'gap' };
  }
  return { ...free, where: 'behind' };
}

export type MoonShape = {
  /** SVG path of the lit region, centred on (0,0), radius r. Empty when dark. */
  path: string;
  litFraction: number;
  /** Horizontal radius of the terminator ellipse. */
  terminatorRx: number;
  side: 'right' | 'left';
};

/**
 * Lit region of the moon disc. The outer limb is a semicircle on the lit side;
 * the terminator is a half-ellipse whose width shrinks to 0 at half illumination.
 * Waxing lights the right limb, waning the left (northern hemisphere view).
 */
export function moonTerminator(illumination: number, waxing: boolean, r: number): MoonShape {
  const k = clamp(illumination, 0, 1);
  const side = waxing ? 'right' : 'left';
  const rx = r * Math.abs(1 - 2 * k);
  if (k <= 0) return { path: '', litFraction: 0, terminatorRx: r, side };
  if (k >= 1) {
    const path = `M 0 ${-r} A ${r} ${r} 0 1 1 0 ${r} A ${r} ${r} 0 1 1 0 ${-r} Z`;
    return { path, litFraction: 1, terminatorRx: r, side };
  }
  // Limb: top -> bottom through the lit side. Right side clockwise (sweep 1).
  const limbSweep = waxing ? 1 : 0;
  // Crescent: terminator bulges toward the lit side; gibbous: away from it.
  const crescent = k < 0.5;
  const termSweep = crescent ? 1 - limbSweep : limbSweep;
  const path = `M 0 ${-r} A ${r} ${r} 0 0 ${limbSweep} 0 ${r} A ${rx} ${r} 0 0 ${termSweep} 0 ${-r} Z`;
  return { path, litFraction: k, terminatorRx: rx, side };
}

export type Star = {
  x: number;
  y: number;
  r: number;
  /** Peak opacity 0.4..1. */
  base: number;
  /** Phase offset 0..1. */
  offset: number;
  /** Whole twinkle cycles per sky clock loop, so the loop is seamless. */
  cycles: number;
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic star field in the upper two thirds of the box. */
export function seededStars(n: number, seed: number, w: number, h: number): Star[] {
  const rand = mulberry32(seed);
  return Array.from({ length: n }, () => ({
    x: rand() * w,
    y: rand() * h * (2 / 3),
    r: 0.6 + rand() * 0.9,
    base: 0.4 + rand() * 0.6,
    offset: rand(),
    cycles: 15 + Math.floor(rand() * 20),
  }));
}

/** Point on the day arc (sine-like hump) for t in 0..1, inside the w x h box. */
export function arcPoint(t: number, w: number, h: number): Point {
  const u = clamp(t, 0, 1);
  const pad = 6;
  const baseY = h - pad;
  const amp = h - 2 * pad;
  return { x: pad + u * (w - 2 * pad), y: baseY - amp * Math.sin(Math.PI * u) };
}

export type ClockState = { elapsed: number; sinceWrite: number };
export type ClockStep = ClockState & { write: boolean; value: number };

/**
 * Throttled clock step for a frame callback. Accumulates frame deltas and only
 * asks for a write once `minMs` has passed. Deltas are capped at 1 s so a
 * resume after a long pause doesn't jump the animation.
 */
export function stepClock(
  state: ClockState,
  deltaMs: number,
  minMs: number,
  loopMs: number,
): ClockStep {
  'worklet';
  const d = Math.min(Math.max(deltaMs, 0), 1000);
  const elapsed = (state.elapsed + d) % loopMs;
  const sinceWrite = state.sinceWrite + d;
  if (sinceWrite < minMs) {
    return { elapsed, sinceWrite, write: false, value: state.elapsed / loopMs };
  }
  return { elapsed, sinceWrite: 0, write: true, value: elapsed / loopMs };
}

export type Crater = { x: number; y: number; r: number; shade: number };

/** Deterministic maria/craters in moon-centred unit coordinates (radius 1), all inside the disc. */
export function moonCraters(seed = 7): Crater[] {
  const rand = mulberry32(seed);
  const out: Crater[] = [];
  let guard = 0;
  while (out.length < 7 && guard++ < 500) {
    const big = out.length < 3;
    const r = big ? 0.2 + rand() * 0.14 : 0.07 + rand() * 0.09;
    const dist = Math.sqrt(rand()) * (0.95 - r);
    const ang = rand() * Math.PI * 2;
    const x = Math.cos(ang) * dist;
    const y = Math.sin(ang) * dist;
    if (out.some((c) => Math.hypot(c.x - x, c.y - y) < (c.r + r) * 0.8)) continue;
    out.push({ x, y, r, shade: big ? 0.5 + rand() * 0.3 : 0.3 + rand() * 0.3 });
  }
  return out;
}
