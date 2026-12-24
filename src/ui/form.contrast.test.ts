import { contrastRatio } from './theme/contrast';
import * as exported from './theme/palettes';
import type { Palette } from './theme/palettes';

const isPalette = (x: unknown): x is Palette =>
  typeof x === 'object' && x !== null && 'danger' in x;
/** Every palette, including the ones kept in maps by time of day. */
const palettes = Object.values(exported)
  .flatMap((x) => (isPalette(x) ? [x] : typeof x === 'object' && x ? Object.values(x) : []))
  .filter(isPalette);

it('finds the palettes', () => expect(palettes.length).toBeGreaterThan(2));

it.each(palettes.map((p) => [p.name, p] as const))('%s: danger buttons are readable', (_, p) => {
  expect(contrastRatio(p.accentInk, p.danger)).toBeGreaterThanOrEqual(4.5);
});
