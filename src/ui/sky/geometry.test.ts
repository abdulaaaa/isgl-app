import {
  arcPoint,
  moonCraters,
  moonPosition,
  moonTerminator,
  placeMoon,
  seededStars,
  stepClock,
  sunPosition,
} from './geometry';

describe('sunPosition', () => {
  const w = 400;
  const h = 300;
  it('moves left to right across the day', () => {
    const a = sunPosition(0, 0, w, h);
    const b = sunPosition(0.5, 60, w, h);
    const c = sunPosition(1, 0, w, h);
    expect(a.x).toBeLessThan(b.x);
    expect(b.x).toBeLessThan(c.x);
  });
  it('peaks at high altitude and sits at the horizon at 0 degrees', () => {
    const noon = sunPosition(0.5, 70, w, h);
    const rise = sunPosition(0, 0, w, h);
    expect(noon.y).toBeLessThan(rise.y);
    expect(sunPosition(1, 0, w, h).y).toBeCloseTo(rise.y);
  });
  it('sinks below the horizon line for negative altitude', () => {
    expect(sunPosition(1, -5, w, h).y).toBeGreaterThan(sunPosition(1, 0, w, h).y);
  });
  it('falls back to centre x when dayProgress is null', () => {
    expect(sunPosition(null, -20, w, h).x).toBeCloseTo(w / 2);
  });
});

describe('moonPosition', () => {
  it('rises with altitude', () => {
    expect(moonPosition(60, 400, 300).y).toBeLessThan(moonPosition(5, 400, 300).y);
  });
});

describe('moonTerminator', () => {
  it('is fully dark at 0', () => {
    const m = moonTerminator(0, true, 10);
    expect(m.litFraction).toBe(0);
    expect(m.path).toBe('');
  });
  it('is fully lit at 1', () => {
    const m = moonTerminator(1, true, 10);
    expect(m.litFraction).toBe(1);
    expect(m.path).toContain('A 10 10');
  });
  it('is half lit at 0.5 with a straight terminator', () => {
    const m = moonTerminator(0.5, true, 10);
    expect(m.litFraction).toBe(0.5);
    expect(m.terminatorRx).toBeCloseTo(0);
  });
  it('widens the terminator toward the extremes', () => {
    expect(moonTerminator(0.25, true, 10).terminatorRx).toBeCloseTo(5);
    expect(moonTerminator(0.75, true, 10).terminatorRx).toBeCloseTo(5);
  });
  it('lights the right limb when waxing and the left when waning', () => {
    expect(moonTerminator(0.3, true, 10).side).toBe('right');
    expect(moonTerminator(0.3, false, 10).side).toBe('left');
    expect(moonTerminator(0.3, true, 10).path).not.toBe(moonTerminator(0.3, false, 10).path);
  });
  it('clamps out-of-range illumination', () => {
    expect(moonTerminator(-1, true, 10).litFraction).toBe(0);
    expect(moonTerminator(2, true, 10).litFraction).toBe(1);
  });
});

describe('seededStars', () => {
  it('is deterministic for a seed and differs across seeds', () => {
    expect(seededStars(40, 7, 400, 300)).toEqual(seededStars(40, 7, 400, 300));
    expect(seededStars(40, 7, 400, 300)).not.toEqual(seededStars(40, 8, 400, 300));
  });
  it('returns n stars in the upper two thirds', () => {
    const stars = seededStars(40, 1, 400, 300);
    expect(stars).toHaveLength(40);
    for (const s of stars) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(400);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThanOrEqual((300 * 2) / 3);
      expect(Number.isInteger(s.cycles)).toBe(true);
    }
  });
});

describe('arcPoint', () => {
  it('runs left to right, peaking in the middle', () => {
    const a = arcPoint(0, 400, 100);
    const m = arcPoint(0.5, 400, 100);
    const b = arcPoint(1, 400, 100);
    expect(a.x).toBeLessThan(m.x);
    expect(m.x).toBeLessThan(b.x);
    expect(m.y).toBeLessThan(a.y);
    expect(a.y).toBeCloseTo(b.y);
  });
  it('stays inside the box', () => {
    for (let t = 0; t <= 1; t += 0.1) {
      const p = arcPoint(t, 400, 100);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(400);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(100);
    }
  });
});

describe('stepClock', () => {
  const loop = 120_000;
  it('does not write for frame deltas under the minimum', () => {
    const s0 = { elapsed: 0, sinceWrite: 0 };
    const a = stepClock(s0, 16, 50, loop);
    expect(a.write).toBe(false);
    expect(a.sinceWrite).toBe(16);
    const b = stepClock(a, 16, 50, loop);
    expect(b.write).toBe(false);
    const c = stepClock(b, 20, 50, loop);
    expect(c.write).toBe(true);
    expect(c.sinceWrite).toBe(0);
    expect(c.elapsed).toBe(52);
    expect(c.value).toBeCloseTo(52 / loop);
  });
  it('keeps elapsed time while throttled and wraps at the loop length', () => {
    const r = stepClock({ elapsed: loop - 10, sinceWrite: 49 }, 20, 50, loop);
    expect(r.write).toBe(true);
    expect(r.value).toBeGreaterThanOrEqual(0);
    expect(r.value).toBeLessThan(1);
    expect(r.elapsed).toBeLessThan(loop);
  });
  it('ignores a huge delta after a pause', () => {
    const r = stepClock({ elapsed: 0, sinceWrite: 0 }, 60_000, 50, loop);
    expect(r.elapsed).toBeLessThanOrEqual(1000);
  });
});

describe('moonCraters', () => {
  it('is deterministic with about 7 craters fully inside the unit disc', () => {
    const a = moonCraters();
    expect(a).toEqual(moonCraters());
    expect(a.length).toBeGreaterThanOrEqual(6);
    expect(a.length).toBeLessThanOrEqual(8);
    for (const c of a) {
      expect(Math.hypot(c.x, c.y) + c.r).toBeLessThanOrEqual(0.95);
      expect(c.r).toBeGreaterThan(0);
      expect(c.shade).toBeGreaterThan(0);
      expect(c.shade).toBeLessThanOrEqual(1);
    }
  });
  it('varies with the seed', () => {
    expect(moonCraters(1)).not.toEqual(moonCraters(2));
  });
});

describe('placeMoon', () => {
  it('sits in the middle of the space a phone page leaves for it', () => {
    const at = placeMoon(60, 30, 390, 844, 560, { top: 140, height: 100 });
    expect(at).toEqual({ x: 390 * 0.74, y: 190, where: 'gap' });
  });
  it('is behind the text when the space is missing or too small', () => {
    expect(placeMoon(60, 30, 390, 844, 560, null).where).toBe('behind');
    expect(placeMoon(60, 30, 390, 844, 560, { top: 140, height: 67 }).where).toBe('behind');
  });
  it('follows its altitude beside the text on a wide window, glow and all', () => {
    const at = placeMoon(60, 60, 1440, 800, 560, { top: 140, height: 200 });
    expect(at).toEqual({ x: 1000 + 180, y: moonPosition(60, 1440, 800).y, where: 'beside' });
    // Too narrow for that: use the space on the page instead.
    const tablet = placeMoon(60, 60, 1024, 800, 560, { top: 140, height: 200 });
    expect(tablet.where).toBe('gap');
  });
});
