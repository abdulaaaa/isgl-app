import { contrastRatio, relativeLuminance } from '../src/ui/theme/contrast';
import { dark, light, skyPalettes, type Palette } from '../src/ui/theme/palettes';

describe('contrast math', () => {
  it('computes luminance extremes', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 5);
  });
  it('black on white is 21', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
  });
  it('#777 on white is about 4.48', () => {
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  });
  it('supports 3-digit hex and rejects garbage', () => {
    expect(contrastRatio('#000', '#fff')).toBeCloseTo(21, 5);
    expect(() => relativeLuminance('nope')).toThrow();
  });
});

const all: Palette[] = [light, dark, ...Object.values(skyPalettes)];

describe('palette WCAG AA contrast', () => {
  it('covers 13 palettes', () => expect(all).toHaveLength(13));

  describe.each(all.map((p) => [p.name, p] as const))('%s', (_n, p) => {
    it.each(['ink', 'inkMuted', 'accent'] as const)('%s >= 4.5 on background and surface', (k) => {
      expect(contrastRatio(p[k], p.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p[k], p.surface)).toBeGreaterThanOrEqual(4.5);
    });
    it('inkFaint >= 3 on background', () => {
      expect(contrastRatio(p.inkFaint, p.background)).toBeGreaterThanOrEqual(3);
    });
    it('accentInk >= 4.5 on accent', () => {
      expect(contrastRatio(p.accentInk, p.accent)).toBeGreaterThanOrEqual(4.5);
    });
    it('ink >= 4.5 on skyBottom', () => {
      expect(contrastRatio(p.ink, p.skyBottom)).toBeGreaterThanOrEqual(4.5);
    });
    it('danger >= 4.5 on background and surface', () => {
      expect(contrastRatio(p.danger, p.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.danger, p.surface)).toBeGreaterThanOrEqual(4.5);
    });
    it.each(['ink', 'inkMuted'] as const)('%s >= 4.5 on surfaceMuted (pills, chips)', (k) => {
      expect(contrastRatio(p[k], p.surfaceMuted)).toBeGreaterThanOrEqual(4.5);
    });
    it('ink >= 4.5 on skyTop (large header title)', () => {
      expect(contrastRatio(p.ink, p.skyTop)).toBeGreaterThanOrEqual(4.5);
    });
    it('scheme matches luminance of background', () => {
      const lum = (c: string) => relativeLuminance(c);
      expect(lum(p.background) > 0.5).toBe(p.scheme === 'light');
    });
  });
});
