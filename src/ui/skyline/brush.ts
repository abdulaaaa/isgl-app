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
  /** A leafy crown with a scalloped edge, lit from the upper left. */
  const crown = (x: number, y: number, rx: number, ry: number, bumps: number, color: string) => {
    /** A point on the edge, clockwise from the left; every other one sits a little further in. */
    const at = (i: number, k = 1) => {
      const angle = Math.PI + (i * 2 * Math.PI) / bumps;
      const reach = k * (i % 2 ? 0.93 : 1);
      return `${n(x + rx * reach * Math.cos(angle))} ${n(y + ry * reach * Math.sin(angle))}`;
    };
    const r = n((Math.PI * (rx + ry)) / bumps / 1.7);
    const edge = (from: number, to: number) =>
      every(from + 1, to, 1)
        .map((i) => `A${r} ${r} 0 0 1 ${at(i)}`)
        .join('');
    const [start, end] = [Math.round(bumps * 0.36), Math.round(bumps * 0.88)];
    return (
      shape(`M${at(0)}${edge(0, bumps)}z`, color) +
      shade(
        `M${at(start)}${edge(start, end)}Q${n(x + rx * 0.35)} ${n(y + ry * 0.62)} ${n(x + rx * 0.42)} ${n(y)}T${at(start)}z`,
        0.6,
      ) +
      light(
        `M${n(x - rx * 0.8)} ${n(y - ry * 0.1)}Q${n(x - rx * 0.68)} ${n(y - ry * 0.75)} ${n(x - rx * 0.05)} ${n(y - ry * 0.84)}Q${n(x - rx * 0.5)} ${n(y - ry * 0.45)} ${n(x - rx * 0.8)} ${n(y - ry * 0.1)}z`,
        0.28,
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
