const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Richer colours on screens that have them, which is how Skia draws the same sky. */
export const CANVAS_OPTIONS: CanvasRenderingContext2DSettings = { colorSpace: 'display-p3' };

let wide: boolean | undefined;
const isWide = () =>
  (wide ??= globalThis.CSS?.supports?.('color', 'color(display-p3 1 1 1)') ?? false);

/** The colour between two #RRGGBB colours, as CSS. */
export function interpolate(from: string, to: string, t: number, alpha = 1): string {
  const b = channels(to);
  const rgb = channels(from).map((a, i) => a + (b[i]! - a) * t);
  return isWide()
    ? `color(display-p3 ${rgb.map((v) => (v / 255).toFixed(4)).join(' ')} / ${alpha})`
    : `rgba(${rgb.map(Math.round).join(', ')}, ${alpha})`;
}

export const solid = (hex: string, alpha = 1) => interpolate(hex, hex, 0, alpha);
