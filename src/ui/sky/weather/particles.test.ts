import {
  intensityLevel,
  lightningAlpha,
  makeParticles,
  MAX_PARTICLES,
  particleCount,
  particlePosition,
} from './particles';

describe('particles', () => {
  it('is deterministic per seed and differs across seeds', () => {
    expect(makeParticles('rain', 50, 7)).toEqual(makeParticles('rain', 50, 7));
    expect(makeParticles('rain', 50, 7)).not.toEqual(makeParticles('rain', 50, 8));
    expect(makeParticles('snow', 30, 1)).toHaveLength(30);
  });

  it('scales count with intensity and caps it', () => {
    for (const kind of ['rain', 'snow'] as const) {
      expect(particleCount(kind, 0)).toBe(0);
      let prev = 0;
      for (let i = 0; i <= 20; i++) {
        const c = particleCount(kind, i / 20);
        expect(c).toBeGreaterThanOrEqual(prev);
        prev = c;
      }
      expect(particleCount(kind, 1)).toBe(MAX_PARTICLES[kind]);
      expect(particleCount(kind, 5)).toBe(MAX_PARTICLES[kind]);
      expect(particleCount(kind, -1)).toBe(0);
    }
  });

  it('maps intensity labels', () => {
    expect([intensityLevel('light'), intensityLevel('moderate'), intensityLevel('heavy')]).toEqual([
      0.35, 0.65, 1,
    ]);
  });

  it('keeps positions inside the canvas for any clock value', () => {
    for (const kind of ['rain', 'snow'] as const) {
      const ps = makeParticles(kind, MAX_PARTICLES[kind], 3);
      for (const clock of [-3.3, -0.0000001, 0, 0.001, 0.37, 0.999999, 1, 2.718, 57.5]) {
        for (const p of ps) {
          const { x, y } = particlePosition(p, kind, clock, 390, 300);
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThan(390);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThan(300);
        }
      }
    }
  });

  it('rain falls faster than snow and wraps seamlessly over a loop', () => {
    const [r] = makeParticles('rain', 1, 2);
    const [s] = makeParticles('snow', 1, 2);
    expect(r!.speed).toBeGreaterThan(s!.speed);
    const a = particlePosition(r!, 'rain', 0, 400, 800);
    const b = particlePosition(r!, 'rain', 1, 400, 800);
    expect(b.y).toBeCloseTo(a.y, 3);
    const sa = particlePosition(s!, 'snow', 0, 400, 800);
    const sb = particlePosition(s!, 'snow', 1, 400, 800);
    expect(sb.y).toBeCloseTo(sa.y, 3);
    expect(sb.x).toBeCloseTo(sa.x, 3);
  });

  it('keeps lightning rare, bounded and well spaced', () => {
    const LOOP = 120_000;
    for (const seed of [1, 2, 99]) {
      const starts: number[] = [];
      let prev = 0;
      let flashing = 0;
      for (let t = 0; t < LOOP; t += 50) {
        const a = lightningAlpha(t / LOOP, seed);
        expect(a).toBeGreaterThanOrEqual(0);
        expect(a).toBeLessThanOrEqual(1);
        if (a > 0 && prev === 0 && (starts.length === 0 || t - starts[starts.length - 1]! > 1000))
          starts.push(t);
        if (a > 0) flashing++;
        prev = a;
      }
      expect(starts.length).toBeLessThanOrEqual(15);
      expect(starts.length).toBeGreaterThan(0);
      for (let i = 1; i < starts.length; i++)
        expect(starts[i]! - starts[i - 1]!).toBeGreaterThanOrEqual(7000);
      expect(flashing * 50).toBeLessThan(LOOP * 0.05);
    }
  });
});
