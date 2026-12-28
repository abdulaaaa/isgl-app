import { FAR_RISE, farOffset, lean, SWAY_LOOP_MS } from './motion';

describe('skyline motion', () => {
  it('leans the trees a little, never flat over, and loops without a jump', () => {
    const at = Array.from({ length: 200 }, (_, i) => lean((i * SWAY_LOOP_MS) / 200, 0));
    expect(Math.max(...at)).toBeLessThan(0.05);
    expect(Math.min(...at)).toBeGreaterThan(-0.01);
    expect(lean(SWAY_LOOP_MS, 0.15)).toBeCloseTo(lean(0, 0.15), 6);
    expect(lean(1000, 0)).not.toBeCloseTo(lean(1000, 0.15), 3);
  });

  it('puts the far campus in place exactly at the end of the page', () => {
    expect(farOffset(900, 300)).toBe(FAR_RISE);
    expect(farOffset(150, 300)).toBe(FAR_RISE / 2);
    expect(farOffset(0, 300)).toBe(0);
    expect(farOffset(-40, 300)).toBe(0); // iOS bounce, or a page that doesn't scroll
    expect(farOffset(10, 0)).toBe(0);
  });
});
