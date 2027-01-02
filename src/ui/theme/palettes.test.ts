import { compositeOver, contrastRatio } from './contrast';
import { purdue } from './palettes';

it('Purdue text and gold are readable on the page, its cards and the glass over them', () => {
  const p = purdue;
  const under = [
    p.background,
    p.surface,
    p.surfaceMuted,
    compositeOver(p.glass, p.background),
    compositeOver(p.glassStrong, p.background),
  ];
  for (const bg of under) {
    for (const color of [p.ink, p.inkMuted, p.accent]) {
      expect([bg, color, contrastRatio(color, bg) >= 4.5]).toEqual([bg, color, true]);
    }
  }
  expect(contrastRatio(p.accentInk, p.accent)).toBeGreaterThanOrEqual(4.5);
});
