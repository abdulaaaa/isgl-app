/**
 * Cars the community knows, parked by the lot and along 1st Street. Side views facing west, the
 * way traffic runs on the masjid's side. No plates or names: only model, shape and colour.
 */
type Car = {
  model: string;
  color: string;
  /** Tenths of a metre, measured from the front bumper and up from the ground. */
  length: number;
  height: number;
  /** Bottom of the windscreen, the roof's two ends, and the bottom of the back window. */
  cowl: [x: number, y: number];
  roof: [from: number, to: number];
  deck: [x: number, y: number];
  wheels: [front: number, rear: number];
  tall?: boolean;
  /** Roof rails and dark plastic along the bottom. */
  outdoor?: boolean;
};

const RAV4: Car = {
  model: '2013 Toyota RAV4',
  color: '#62604A',
  length: 45.7,
  height: 16.6,
  cowl: [11, 10.8],
  roof: [18.5, 36.5],
  deck: [43.5, 11.4],
  wheels: [9, 35.6],
  tall: true,
};
const ILX: Car = {
  model: '2013 Acura ILX',
  color: '#858A91',
  length: 45.5,
  height: 14.1,
  cowl: [12.5, 9.2],
  roof: [20.5, 29.5],
  deck: [39.5, 9.9],
  wheels: [8.9, 35.6],
};
const BMW_330I: Car = {
  model: '2020 BMW 330i',
  color: '#666B73',
  length: 47.1,
  height: 14.4,
  cowl: [15, 9.3],
  roof: [22, 31],
  deck: [41, 10],
  wheels: [8, 36.5],
};
const OUTBACK: Car = {
  model: '2016 Subaru Outback',
  color: '#667B8E',
  length: 48.2,
  height: 16.8,
  cowl: [12.5, 10.4],
  roof: [20, 40],
  deck: [46, 11.3],
  wheels: [9.3, 36.8],
  tall: true,
  outdoor: true,
};
const CAMRY: Car = {
  model: '2004 Toyota Camry',
  color: '#2B4070',
  length: 48,
  height: 14.9,
  cowl: [12, 9.6],
  roof: [20, 31],
  deck: [40.5, 10.5],
  wheels: [9.3, 36.5],
};
const X5: Car = {
  model: '2010 BMW X5',
  color: '#9C2430',
  length: 48.5,
  height: 17.7,
  cowl: [14, 11.6],
  roof: [21, 39],
  deck: [46, 12.4],
  wheels: [8.6, 37.9],
  tall: true,
};
const SENTRA: Car = {
  model: '2012 Nissan Sentra',
  color: '#A3A7AC',
  length: 45.7,
  height: 15.1,
  cowl: [10, 9.8],
  roof: [18.5, 31],
  deck: [39.5, 10.9],
  wheels: [8.8, 35.7],
};

/** Where each car stands: its front bumper, the ground, and the size of a tenth of a metre. */
export const PARKED: { car: Car; x: number; y: number; size: number }[] = [
  // By the lot, a little further away.
  { car: ILX, x: 229, y: 197.5, size: 0.79 },
  { car: CAMRY, x: 276, y: 197.5, size: 0.79 },
  { car: SENTRA, x: 325, y: 197.5, size: 0.79 },
  // Along the curb, clear of the way into the lot.
  { car: RAV4, x: 4, y: 218.5, size: 0.93 },
  { car: BMW_330I, x: 54, y: 218.5, size: 0.93 },
  { car: OUTBACK, x: 105, y: 218.5, size: 0.93 },
  { car: X5, x: 157, y: 218.5, size: 0.93 },
];

export type CarLook = {
  /** Mixed into the paint, so that evening and night fall on the cars too. */
  tint: string;
  amount: number;
  glass: string;
  dark: string;
  rim: string;
  line: string;
  shade: string;
  depth: number;
  light: string;
  /** The colour of settled snow, or null. */
  snow: string | null;
};

function mix(a: string, b: string, t: number): string {
  const part = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5]
    .map((i) =>
      Math.round(part(a, i) * (1 - t) + part(b, i) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

const r = (v: number) => String(Math.round(v * 10) / 10);

function drawCar(car: Car, look: CarLook): string {
  const { length: l, height: h, cowl, roof, deck, wheels, tall, outdoor } = car;
  const paint = (hex: string) => mix(hex, look.tint, look.amount);
  const color = paint(car.color);
  const under = tall ? 2.8 : 2;
  const wheel = tall ? 3.7 : 3.2;
  const nose = cowl[1] * 0.78;
  const middle = (roof[0] + roof[1]) / 2;
  const hood = `M1.2 ${r(-nose)}Q${r(cowl[0] * 0.4)} ${r(-cowl[1] + 0.3)} ${cowl[0]} ${-cowl[1]}`;
  const top = `${roof[0]} ${r(-h * 0.98)}Q${middle} ${r(-h * 1.02)} ${roof[1]} ${r(-h * 0.97)}`;
  const tail = `L${deck[0]} ${-deck[1]}Q${r(l - 1.5)} ${r(-deck[1] - 0.1)} ${r(l - 0.5)} ${r(-deck[1] + 1)}`;
  const line = (d: string, stroke: string, width: number, extra = '') =>
    `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;
  const fill = (d: string, paintColor: string, extra = '') =>
    `<path d="${d}" fill="${paintColor}" ${extra}/>`;
  const at = (size: number, stroke: string) =>
    line(wheels.map((x) => `M${x} ${-wheel}h.1`).join(''), stroke, size);
  const dim = (level: number) => `opacity="${r(look.depth * level)}"`;
  const pillar = middle + 1;
  return [
    // Its shadow on the ground.
    fill(`M1 -1.500H${r(l + 3)}L${r(l + 1)} 1H0z`, look.shade, dim(1.6)),
    fill(
      `M1 ${-under}Q-0.4 ${r(-nose * 0.6)} ${hood.slice(1)}L${top}${tail}Q${r(l + 0.2)} ${r(-deck[1] * 0.5)} ${r(l - 0.8)} ${-under}z`,
      color,
      `stroke="${look.line}" stroke-width="0.9"`,
    ),
    // The lower half turns away from the light; the shoulder catches it.
    fill(
      `M0.8 ${-under}V${r(-cowl[1] * 0.5)}H${r(l - 0.4)}L${r(l - 0.8)} ${-under}z`,
      outdoor ? look.dark : look.shade,
      outdoor ? 'opacity="0.55"' : dim(1),
    ),
    line(
      `M2.500 ${r(-nose - 0.3)}L${cowl[0]} ${r(-cowl[1] + 1)}L${r(l - 2)} ${r(-deck[1] + 1.2)}`,
      look.light,
      0.6,
      'opacity="0.45"',
    ),
    // Side windows, split by the door pillars, with a streak of sky.
    fill(
      `M${r(cowl[0] + 2.6)} ${r(-cowl[1] - 0.2)}L${r(roof[0] + 1)} ${r(-h + 1.6)}H${r(roof[1] - 0.6)}L${r(deck[0] - (tall ? 1.6 : 3.4))} ${r(-deck[1] - 0.3)}z`,
      look.glass,
    ),
    line(
      `M${pillar} ${r(-h + 1)}V${r(-cowl[1])}${tall ? `M${roof[1] - 3} ${r(-h + 1)}L${roof[1] - 1} ${r(-deck[1])}` : ''}`,
      color,
      1.3,
    ),
    line(`M${roof[0] + 2.5} ${r(-h + 2.4)}l-2.500 2.8`, look.light, 0.8, 'opacity="0.4"'),
    // Door seams and handles.
    line(
      `M${r(cowl[0] + 3)} ${r(-cowl[1])}V${-under - 1}M${pillar} ${r(-cowl[1])}V${-under - 1}M${r(pillar + 8.5)} ${r(-deck[1])}V${r(-wheel * 2 - 0.8)}`,
      look.line,
      0.4,
      'opacity="0.55"',
    ),
    line(
      `M${r(pillar - 3)} ${r(-cowl[1] + 1.8)}h1.6M${r(pillar + 5.5)} ${r(-cowl[1] + 1.8)}h1.6`,
      look.line,
      0.5,
    ),
    // Head and tail lights, off because it is parked.
    line(`M1.700 ${r(-nose + 1)}l2.600 -0.5`, paint('#F2F4F6'), 1.3),
    line(`M${r(l - 1.2)} ${r(-deck[1] + 2)}v1.6`, paint('#C22A2A'), 1.5),
    outdoor ? line(`M${roof[0] + 2} ${r(-h - 0.7)}H${roof[1] - 1}`, look.dark, 0.7) : '',
    at(wheel * 2 + 1.2, look.shade),
    at(wheel * 2, look.dark),
    at(wheel * 1.2, look.rim),
    at(1, look.dark),
    // Outlined, or white roofs would vanish against white ground.
    look.snow ? line(`${hood}M${top}`, look.line, 3) + line(`${hood}M${top}`, look.snow, 1.6) : '',
  ].join('');
}

export const parkedCars = (look: CarLook): string[] =>
  PARKED.map(
    ({ car, x, y, size }) =>
      `<g transform="translate(${x} ${y}) scale(${size})">${drawCar(car, look)}</g>`,
  );
