import { COLORS, GLOW, type Look } from './colors';

/** One decimal, or two: the drawing doesn't need more, and the text stays short. */
export const n = (v: number) => String(Math.round(v * 10) / 10);
export const n2 = (v: number) => String(Math.round(v * 100) / 100);
export const every = (from: number, to: number, step: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

/** The strokes and shapes every part of the drawing is made of, in one light. */
export function makeBrush(look: Look, snow: boolean) {
  const c = COLORS[look];
  const ink = `stroke="${c.line}" stroke-width="0.9"`;
  const fill = (d: string, color: string, extra = '') =>
    `<path d="${d}" fill="${color}"${extra && ` ${extra}`}/>`;
  const shape = (d: string, color: string) => fill(d, color, ink);
  const stroke = (d: string, color: string, size: number, extra = '') =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${size}"${extra && ` ${extra}`}/>`;
  const shade = (d: string, level = 1) => fill(d, c.shade, `opacity="${n2(c.depth * level)}"`);
  const light = (d: string, level: number) =>
    fill(d, c.light, `opacity="${n2(look === 'night' ? level / 2 : level)}"`);
  const glow = (x: number, y: number, r: number, level = 1) =>
    c.lights
      ? `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#glow)" opacity="${c.lights * level}"/>`
      : '';
  const pine = (x: number, y: number, s: number) =>
    shape(
      `M${x - 6 * s} ${y}Q${x - 4 * s} ${y - 16 * s} ${x} ${y - 24 * s}Q${x + 4 * s} ${y - 16 * s} ${x + 6 * s} ${y}z`,
      c.pine,
    );
  /** The side of a pine that faces away from the light. */
  const pineShade = (x: number, y: number, s: number) =>
    `M${x} ${n(y - 24 * s)}Q${n(x + 4 * s)} ${n(y - 16 * s)} ${n(x + 6 * s)} ${y}H${n(x - s)}Q${n(x + 2 * s)} ${n(y - 12 * s)} ${x} ${n(y - 24 * s)}z`;
  const rect = (x: number, y: number, rw: number, rh: number) =>
    `M${n(x)} ${n(y)}h${n(rw)}v${n(rh)}h${n(-rw)}z`;
  const dots = (at: number[][], color: string, size: number) =>
    stroke(at.map(([x, y]) => `M${x} ${y}h.1`).join(''), color, size);
  /** A row of windows is one thick dashed line. */
  const windowRow = (from: number, to: number, y: number, tall: number, gap: number) =>
    `<path d="M${from} ${y}H${to}" stroke="${c.pane}" stroke-width="${tall}" stroke-linecap="butt" stroke-dasharray="3.6 ${gap}"/>` +
    // After dark somebody is home behind every third one.
    (look === 'night'
      ? `<path d="M${from + ((y * 7) % 3) * (3.6 + gap)} ${y}H${to}" stroke="${GLOW}" stroke-width="${tall}" stroke-linecap="butt" stroke-dasharray="3.6 ${n(gap * 3 + 7.2)}" opacity="0.6"/>`
      : '');
  const farTree = (x: number, y: number, size: number, color = c.leaves) =>
    stroke(`M${x} ${y}v${-size}`, c.pane, 1.6) +
    (snow
      ? stroke(
          `M${x} ${y - size}l${n(-size * 0.3)} ${n(-size * 0.5)}M${x} ${y - size}l${n(size * 0.35)} ${n(-size * 0.5)}M${x} ${n(y - size * 0.8)}l${n(size * 0.5)} ${n(-size * 0.3)}M${x} ${n(y - size * 0.7)}l${n(-size * 0.5)} ${n(-size * 0.3)}`,
          c.pane,
          1.1,
        )
      : dots(
          [
            [x, y - size * 1.25],
            [x - size * 0.32, y - size * 0.95],
            [x + size * 0.34, y - size * 0.98],
          ],
          color,
          Number(n(size * 0.8)),
        ));
  /** A quiet storybook crown without outlines, so the masjid stands out: a few cloud-shaped puffs, with branches and sky showing between them. */
  const crown = (puffs: [x: number, y: number, half: number, up: number][], color: string) => {
    const each = (draw: (x: number, y: number, a: number, h: number) => string) =>
      puffs.map((p) => draw(...p)).join('');
    return (
      fill(
        each((x, y, a, h) => {
          const [small, big] = [n(a * 0.42), n(a * 0.55)];
          return `M${x - a} ${y}a${small} ${small} 0 0 1 ${n(a / 2)} ${n(-h)}a${big} ${big} 0 0 1 ${a} 0a${small} ${small} 0 0 1 ${n(a / 2)} ${n(h)}q${-a} ${n(h * 0.9)} ${-2 * a} 0z`;
        }),
        color,
      ) +
      shade(
        each(
          (x, y, a, h) =>
            `M${x + a} ${y}q${-a} ${n(h * 0.9)} ${-2 * a} 0q${a} ${n(h * 0.2)} ${2 * a} 0z`,
        ),
        0.3,
      )
    );
  };
  const roofOf = (color: string) => (snow ? c.snow : color);
  return {
    look,
    snow,
    c,
    ink,
    fill,
    shape,
    stroke,
    shade,
    light,
    glow,
    pine,
    pineShade,
    rect,
    dots,
    windowRow,
    farTree,
    crown,
    roofOf,
  };
}

export type Brush = ReturnType<typeof makeBrush>;
