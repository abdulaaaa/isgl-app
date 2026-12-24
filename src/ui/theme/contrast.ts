function parseHex(hex: string): [number, number, number] {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 8) h = h.slice(0, 6);
  if (h.length === 3)
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error(`Invalid hex color: ${hex}`);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

/** WCAG 2.x relative luminance of an sRGB hex color. */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** WCAG 2.x contrast ratio, 1..21. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Alpha (0..1) of a #RRGGBBAA colour; 1 for #RGB / #RRGGBB. */
export function alphaOf(hex: string): number {
  const h = hex.trim().replace(/^#/, '');
  return h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
}

/** The opaque colour seen when a (possibly translucent) colour is laid over an opaque one. */
export function compositeOver(fg: string, bg: string): string {
  const a = alphaOf(fg);
  const f = parseHex(fg);
  const b = parseHex(bg);
  return (
    '#' +
    f
      .map((c, i) => Math.round(c * a + b[i]! * (1 - a)))
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}
