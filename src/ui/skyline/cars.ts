import type { Crowd } from '../../domain/crowd';

/**
 * The cars at ISGL: the community's own and a few passers-by, more or fewer with the prayers.
 * Where they parked is different every time the app is opened, except for the one with its own spot. In front of the masjid two spots face
 * its wall and two lie side-on, one behind the other, and a slanted row runs back along its east side; along 1st Street cars face west, the
 * way traffic runs on the masjid's side. This ships to every browser, so it holds shapes and colours only: no plates, models or names.
 */
export type Car = {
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
  color: '#858A91',
  length: 45.5,
  height: 14.1,
  cowl: [12.5, 9.2],
  roof: [20.5, 29.5],
  deck: [39.5, 9.9],
  wheels: [8.9, 35.6],
};
const BMW_330I: Car = {
  color: '#666B73',
  length: 47.1,
  height: 14.4,
  cowl: [15, 9.3],
  roof: [22, 31],
  deck: [41, 10],
  wheels: [8, 36.5],
};
const OUTBACK: Car = {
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
  color: '#2B4070',
  length: 48,
  height: 14.9,
  cowl: [12, 9.6],
  roof: [20, 31],
  deck: [40.5, 10.5],
  wheels: [9.3, 36.5],
};
const X5: Car = {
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
  color: '#A3A7AC',
  length: 45.7,
  height: 15.1,
  cowl: [10, 9.8],
  roof: [18.5, 31],
  deck: [39.5, 10.9],
  wheels: [8.8, 35.7],
};

export const COMMUNITY: Car[] = [RAV4, ILX, BMW_330I, OUTBACK, CAMRY, X5, SENTRA];
/** These two never leave. */
export const ALWAYS: readonly Car[] = [RAV4, SENTRA];
/** How likely each other car is to be there: the community's, and a passer-by's. */
export const CHANCE: Record<Crowd, { community: number; other: number }> = {
  full: { community: 0.9, other: 0.7 },
  some: { community: 0.5, other: 0.3 },
  day: { community: 0.2, other: 0.12 },
  few: { community: 0.15, other: 0.08 },
  night: { community: 0.03, other: 0.08 },
};
const PASSERS_BY = 3;

/** Anybody's cars, in the colours most cars have. */
const SHAPES: Omit<Car, 'color'>[] = [
  {
    length: 46.5,
    height: 14.6,
    cowl: [12.5, 9.5],
    roof: [21, 31],
    deck: [40.5, 10.2],
    wheels: [9, 36],
  },
  {
    length: 40.5,
    height: 14.9,
    cowl: [10, 9.6],
    roof: [17.5, 32],
    deck: [38.5, 10.4],
    wheels: [8, 33],
  },
  {
    length: 46,
    height: 17,
    cowl: [11.5, 11],
    roof: [18.5, 38.5],
    deck: [44, 11.8],
    wheels: [8.8, 35.8],
    tall: true,
  },
  {
    length: 50.5,
    height: 17.4,
    cowl: [9, 10.6],
    roof: [19, 44],
    deck: [48.5, 11.6],
    wheels: [9.6, 40],
    tall: true,
  },
];
const PAINTS = ['#EEF0F2', '#2A2D33', '#B9BDC2', '#4A6FA5', '#A79B86', '#3E5A4B'];

/** The middle of the back bumper, and its height in the picture. */
type Spot = {
  x: number;
  y: number;
  /** Side-on, with `x` at the front bumper; or slanted, beside the building. */
  way?: 'across' | 'beside';
  /** Tenths of a metre further back than `y`. */
  back?: number;
};

export type Parked = {
  lot: (Spot & { car: Car })[];
  /** The front bumper. */
  street: { car: Car; x: number }[];
};

/** From one slanted spot to the next, in tenths of a metre. */
const BESIDE_GAP = 75;
/** Two spots facing the wall, two side-on and one behind the other, and a row beside the building. */
export const SPOTS: readonly Spot[] = [
  { x: 221, y: 195 },
  { x: 248, y: 195 },
  { x: 343, y: 187, way: 'across' },
  { x: 343, y: 196.5, way: 'across' },
  // The first one's nose is level with the masjid's front corner; the last is at the back.
  ...[0, 1, 2].map((i) => ({ x: 404, y: 197, way: 'beside' as const, back: 56 + i * BESIDE_GAP })),
];
/** The green RAV4's own spot, day and night: the first one beside the masjid. */
export const RESERVED = { car: RAV4, spot: SPOTS.find((s) => s.way === 'beside')! };
/** The ways in from 1st Street: the front lot's, and the alley's. Nobody parks across them. */
export const FRONT_WAY = { from: 206, to: 300 };
export const SIDE_WAY = { from: 388, to: 436 };
/** The yellow curb on both sides of each. */
export const YELLOW = 15;
/** The curb a phone shows west of them; the community's cars always park within it. */
const CURB = { from: 2, to: FRONT_WAY.from - YELLOW };
/** Russell Street joins just west of here. */
const CORNER = -84;
const MIN_GAP = 5;

/** Repeatable random numbers from 0 up to 1 (mulberry32). */
function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Who is here and where they parked. The same `seed` always gives everyone the same place, so when
 * the crowd changes cars only come or go.
 */
export function park(seed: number, crowd: Crowd, left: number, right: number): Parked {
  const roll = dice(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(roll() * list.length)]!;
  const shuffle = <T>(list: readonly T[]) =>
    list
      .map((item) => ({ item, order: roll() }))
      .sort((a, b) => a.order - b.order)
      .map(({ item }) => item);
  const stranger = (): Car => ({ ...pick(SHAPES), color: pick(PAINTS) });

  const chance = CHANCE[crowd];
  const cars = shuffle([
    ...COMMUNITY.filter((car) => car !== RESERVED.car).map((car) => ({
      car,
      here: roll() < chance.community || ALWAYS.includes(car),
    })),
    ...Array.from({ length: PASSERS_BY }, () => ({ car: stranger(), here: roll() < chance.other })),
  ]);

  const free = SPOTS.filter((spot) => spot !== RESERVED.spot);
  const lot: Parked['lot'] = shuffle(free).flatMap((spot, i) => {
    const { car, here } = cars[i]!;
    return here ? [{ ...spot, car }] : [];
  });
  lot.push({ ...RESERVED.spot, car: RESERVED.car });
  lot.sort((a, b) => a.x - b.x || (b.back ?? 0) - (a.back ?? 0) || a.y - b.y);

  const row = cars.slice(free.length);
  const taken = row.reduce((sum, { car }) => sum + car.length * STREET_SIZE + MIN_GAP, 0);
  // Share the free curb out unevenly, including before the first car and after the last.
  const shares = [...row, null].map(() => roll() ** 2 + 0.05);
  const unit = (CURB.to - CURB.from - taken) / shares.reduce((a, b) => a + b, 0);
  const street: Parked['street'] = [];
  const stand = (car: Car, x: number) => street.push({ car, x: Math.round(x * 10) / 10 });
  let x = CURB.from;
  row.forEach(({ car, here }, i) => {
    x += shares[i]! * unit;
    if (here) stand(car, x);
    x += car.length * STREET_SIZE + MIN_GAP;
  });
  // A wide window shows more curb on both sides, for passers-by only.
  const fillCurb = (from: number, to: number) => {
    let at = from + roll() * 90;
    for (;;) {
      const car = stranger();
      const end = at + car.length * STREET_SIZE;
      if (end > to) return;
      if (roll() < chance.other) stand(car, at);
      at = end + MIN_GAP + roll() * 130;
    }
  };
  fillCurb(Math.max(left, CORNER), CURB.from - MIN_GAP);
  fillCurb(SIDE_WAY.to + YELLOW, right);
  return { lot, street };
}

const CURB_Y = 218.5;
/** The size of a tenth of a metre: the lot is a little further away than the street. */
const LOT_SIZE = 0.79;
export const STREET_SIZE = 0.93;
/** Where the alley and the cars along it run to. */
const SIDE_VANISH = { x: 388, y: 146 };
/** How far the cars beside the building turn their noses to it. */
const SLANT = (35 * Math.PI) / 180;
/** How things shrink with every tenth of a metre further back. */
const SHRINK = 0.0048;

const r = (v: number) => String(Math.round(v * 10) / 10);

/** The yellow lines between the slanted spots. */
export const SLANTED_LINES = SPOTS.filter((s) => s.way === 'beside')
  .map(({ x, y, back = 0 }) => {
    const at = (along: number) => {
      const k = 1 / (1 + (back + BESIDE_GAP / 2 + along * Math.cos(SLANT)) * SHRINK);
      const across = x - along * Math.sin(SLANT) * LOT_SIZE;
      return `${r(SIDE_VANISH.x + (across - SIDE_VANISH.x) * k)} ${r(SIDE_VANISH.y + (y + 0.5 - SIDE_VANISH.y) * k)}`;
    };
    return `M${at(-6)}L${at(42)}`;
  })
  .join('');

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

/** From the side, its front bumper at 0,0. */
function carFromSide(car: Car, look: CarLook): string {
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
    `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}"${extra && ` ${extra}`}/>`;
  const fill = (d: string, paintColor: string, extra = '') =>
    `<path d="${d}" fill="${paintColor}"${extra && ` ${extra}`}/>`;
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
    // The sky's streak on the glass, and the shoulder that catches the light.
    line(
      `M2.500 ${r(-nose - 0.3)}L${cowl[0]} ${r(-cowl[1] + 1)}L${r(l - 2)} ${r(-deck[1] + 1.2)}M${roof[0] + 2.5} ${r(-h + 2.4)}l-2.500 2.8`,
      look.light,
      0.7,
      'opacity="0.45"',
    ),
    // Door seams and handles.
    line(
      `M${r(cowl[0] + 3)} ${r(-cowl[1])}V${-under - 1}M${pillar} ${r(-cowl[1])}V${-under - 1}M${r(pillar + 8.5)} ${r(-deck[1])}V${r(-wheel * 2 - 0.8)}M${r(pillar - 3)} ${r(-cowl[1] + 1.8)}h1.6M${r(pillar + 5.5)} ${r(-cowl[1] + 1.8)}h1.6`,
      look.line,
      0.45,
      'opacity="0.6"',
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

/**
 * From behind and a little above, with its nose running back towards `vanish`, or turned left of it
 * by `turn`.
 */
function carFromBehind(
  car: Car,
  look: CarLook,
  [cx, ground]: [number, number],
  vanish: { x: number; y: number },
  start = 0,
  turn = 0,
): string {
  const { length: l, height: h, cowl, roof, deck, wheels, tall } = car;
  const color = mix(car.color, look.tint, look.amount);
  const red = mix('#C22A2A', look.tint, look.amount);
  const under = tall ? 2.8 : 2;
  const belt = deck[1];
  /** Across from the middle, back from the rear bumper, and up from the ground. */
  const at = (across: number, back: number, up: number) => {
    const k = 1 / (1 + (start + across * Math.sin(turn) + back * Math.cos(turn)) * SHRINK);
    const aside = across * Math.cos(turn) - back * Math.sin(turn);
    const px = vanish.x + (cx + aside * LOT_SIZE - vanish.x) * k;
    const py = vanish.y + (ground - up * LOT_SIZE - vanish.y) * k;
    return `${r(px)} ${r(py)}`;
  };
  type Point = [across: number, back: number, up: number];
  const face = (points: Point[]) => `M${points.map((p) => at(...p)).join('L')}z`;
  const fill = (d: string, paint: string, extra = '') =>
    `<path d="${d}" fill="${paint}"${extra && ` ${extra}`}/>`;
  const edge = `stroke="${look.line}" stroke-width="0.6"`;
  const glassAt = l - deck[0];
  const [roofBack, roofFront] = [l - roof[1], l - roof[0]];
  // The side we see is the one nearer the point everything runs to.
  const side = turn || cx > vanish.x ? -1 : 1;
  const flat = (half: number, near: number, far: number, up: number, up2 = up, half2 = half) =>
    face([
      [-half, near, up],
      [half, near, up],
      [half2, far, up2],
      [-half2, far, up2],
    ]);
  const wheelsAt = wheels
    .map((x) =>
      face([
        [side * 9.1, l - x - 3.2, 0],
        [side * 9.1, l - x + 3.2, 0],
        [side * 9.1, l - x + 3.2, 5],
        [side * 9.1, l - x - 3.2, 5],
      ]),
    )
    .join('');
  const trunk = flat(8.8, 0.4, glassAt, belt);
  const top = flat(6.8, roofBack, roofFront, h);
  return [
    fill(
      face([
        [-9, 0, 0],
        [12, 0, 0],
        [12, l, 0],
        [-9, l, 0],
      ]),
      look.shade,
      `opacity="${r(look.depth * 1.6)}"`,
    ),
    fill(
      face([
        [side * 9, 0, under],
        [side * 9, 0, belt],
        [side * 9, l - cowl[0], cowl[1]],
        [side * 9, l - 1, cowl[1] * 0.78],
        [side * 9, l - 1, under],
      ]),
      color,
      edge,
    ),
    fill(
      wheelsAt +
        [-7.2, 7.2]
          .map((x) =>
            face([
              [x - 1.4, 0, 0],
              [x + 1.4, 0, 0],
              [x + 1.4, 0, 3],
              [x - 1.4, 0, 3],
            ]),
          )
          .join(''),
      look.dark,
    ),
    fill(
      face([
        [side * 8.8, glassAt, belt],
        [side * 6.8, roofBack, h],
        [side * 6.8, roofFront, h],
        [side * 8.8, l - cowl[0], cowl[1]],
      ]),
      look.glass,
      edge,
    ),
    fill(flat(8.6, glassAt, roofBack, belt, h, 6.8), color, edge),
    fill(flat(7.4, glassAt + 0.6, roofBack - 0.4, belt + 0.7, h - 0.9, 5.9), look.glass),
    fill(top + trunk, look.snow ?? color, edge),
    look.snow ? '' : fill(top + trunk, look.light, 'opacity="0.18"'),
    // The back itself: lights off, and nothing on the plate.
    fill(flat(9, 0, 0, under, belt), color, edge),
    fill(flat(8.8, 0, 0, under + 0.2, belt * 0.48), look.shade, `opacity="${r(look.depth)}"`),
    fill(
      [-7, 7]
        .map((x) =>
          face([
            [x - 1.7, 0, belt - 3],
            [x + 1.7, 0, belt - 3],
            [x + 1.7, 0, belt - 1],
            [x - 1.7, 0, belt - 1],
          ]),
        )
        .join(''),
      red,
    ),
    fill(flat(2.2, 0, 0, belt * 0.5, belt * 0.5 + 2), look.rim),
  ].join('');
}

/** Back to front. `vanish` is where the lot's stall lines run to. */
export const drawCars = (
  { lot, street }: Parked,
  look: CarLook,
  vanish: { x: number; y: number },
): string[] => [
  ...lot.map(({ car, x, y, way, back }) =>
    way === 'across'
      ? // Facing east.
        `<g transform="translate(${x} ${y}) scale(${-LOT_SIZE} ${LOT_SIZE})">${carFromSide(car, look)}</g>`
      : way === 'beside'
        ? carFromBehind(car, look, [x, y], SIDE_VANISH, back, SLANT)
        : // Nearly straight: a true view from here would fan the cars out.
          carFromBehind(car, look, [x, y], { x: x + (vanish.x - x) * 0.15, y: vanish.y }),
  ),
  ...street.map(
    ({ car, x }) =>
      `<g transform="translate(${x} ${CURB_Y}) scale(${STREET_SIZE})">${carFromSide(car, look)}</g>`,
  ),
];
