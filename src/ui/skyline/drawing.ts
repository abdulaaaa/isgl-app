import type { SkyPhase } from '../theme';

/**
 * ISGL's own building as one still SVG, seen from across 1st Street and laid out from a street
 * photo (April 2026): the brick masjid facing you, its green-domed gazebo on the corner, and the
 * Purdue hall running away along Russell Street. Pure text, so the phone apps (Skia) and the web
 * (an image) draw exactly the same picture. Only the colours change.
 */

/** The drawing is laid out for a phone this wide, and grows until GROW_TO on wider screens. */
const ART_WIDTH = 390;
const GROW_TO = 560;
/** Where the lawn meets the sidewalk, and how much street shows above the tab bar. */
const STREET_Y = 203;
const STREET_SHOWN = 28;

type Look = 'day' | 'golden' | 'night';

type Colors = {
  brick: string;
  brickShade: string;
  cream: string;
  trim: string;
  roof: string;
  dome: string;
  domeLight: string;
  crescent: string;
  wood: string;
  window: string;
  door: string;
  lawn: string;
  lawnFar: string;
  far: string;
  tree: string;
  pine: string;
  sidewalk: string;
  road: string;
  lane: string;
  line: string;
  lamp: string;
  snow: string;
  sign: string;
  /** The shaded back of the porch. */
  porch: string;
  iron: string;
  notice: string;
  yellow: string;
  pink: string;
  /** Neighbours are paler and have no outlines, so the masjid stands out. */
  hall: string;
  hallRoof: string;
  stone: string;
  pane: string;
  house: string;
  houseRoof: string;
  leaves: string;
  blossom: string;
  /** 0 = lights off. */
  lights: number;
};

const COLORS: Record<Look, Colors> = {
  day: {
    brick: '#B9593E',
    brickShade: '#A64C34',
    cream: '#E9CF9F',
    trim: '#F1E3C4',
    roof: '#5B6878',
    dome: '#2F6F5A',
    domeLight: '#4B8F77',
    crescent: '#2F6F5A',
    wood: '#A98256',
    window: '#40566F',
    door: '#8A5A33',
    lawn: '#8DB57C',
    lawnFar: '#A9C997',
    far: '#A9C3D6',
    tree: '#6E9C62',
    pine: '#3F6E55',
    sidewalk: '#E3E6E8',
    road: '#B3BCC6',
    lane: '#F0C04A',
    line: '#0B1B3A',
    lamp: '#FFFFFF',
    snow: '#FFFFFF',
    sign: '#F4F4F0',
    porch: '#C9A874',
    iron: '#1F2937',
    notice: '#BFDCEB',
    yellow: '#E8B93A',
    pink: '#C45FA5',
    hall: '#C29A8C',
    hallRoof: '#95A1AF',
    stone: '#E4DCCD',
    pane: '#8090A3',
    house: '#EDF0F2',
    houseRoof: '#A3ADB9',
    leaves: '#9CBD90',
    blossom: '#E7A9C4',
    lights: 0,
  },
  golden: {
    brick: '#9E4636',
    brickShade: '#8A3B2F',
    cream: '#E3B787',
    trim: '#F0CFA4',
    roof: '#4B4660',
    dome: '#2B5A50',
    domeLight: '#4C7C68',
    crescent: '#2B5A50',
    wood: '#8B6146',
    window: '#FFD27A',
    door: '#6E4330',
    lawn: '#8A8A62',
    lawnFar: '#A9A074',
    far: '#D49A92',
    tree: '#A8623F',
    pine: '#3C5148',
    sidewalk: '#EBCDB9',
    road: '#B8979A',
    lane: '#F0C04A',
    line: '#2A1B3A',
    lamp: '#FFE2A0',
    snow: '#FFF3EA',
    sign: '#F6E3CF',
    porch: '#B98457',
    iron: '#2B2136',
    notice: '#D9C6BE',
    yellow: '#D99A35',
    pink: '#A84F7E',
    hall: '#B97C6B',
    hallRoof: '#85758A',
    stone: '#E6C4A6',
    pane: '#F0C389',
    house: '#EED2C0',
    houseRoof: '#9B828D',
    leaves: '#B08A62',
    blossom: '#D88C98',
    lights: 0.55,
  },
  night: {
    brick: '#553247',
    brickShade: '#472A40',
    cream: '#7C6A70',
    trim: '#93808A',
    roof: '#1E2847',
    dome: '#1F5150',
    domeLight: '#357070',
    crescent: '#FFE3A3',
    wood: '#4C3F52',
    window: '#FFCF73',
    door: '#5A3B3C',
    lawn: '#16283F',
    lawnFar: '#1C3249',
    far: '#24315C',
    tree: '#20394A',
    pine: '#142A38',
    sidewalk: '#3A4368',
    road: '#1B2346',
    lane: '#B9A46E',
    line: '#8FA3D6',
    lamp: '#FFE3A3',
    snow: '#A9B8DC',
    sign: '#C9C3CF',
    porch: '#5C4A50',
    iron: '#0A1022',
    notice: '#50648C',
    yellow: '#7D6A48',
    pink: '#5F4468',
    hall: '#2D2B4E',
    hallRoof: '#1B2347',
    stone: '#4B4C70',
    pane: '#1A2145',
    house: '#37426B',
    houseRoof: '#232D56',
    leaves: '#1D3049',
    blossom: '#5C4670',
    lights: 1,
  },
};

const LOOKS: Record<SkyPhase, Look> = {
  preDawn: 'night',
  fajrTwilight: 'night',
  sunrise: 'golden',
  morning: 'day',
  midday: 'day',
  afternoon: 'day',
  goldenHour: 'golden',
  sunset: 'golden',
  eveningTwilight: 'night',
  night: 'night',
  lastThird: 'night',
};

const GLOW = '#FFCB6B';

const n = (v: number) => String(Math.round(v * 10) / 10);
type Row = [from: number, to: number, y: number];
const rowsPath = (rows: Row[]) =>
  rows.map(([from, to, y]) => `M${n(from)} ${n(y)}H${n(to)}`).join('');
const every = (from: number, to: number, step: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

// The masjid's front: 136 to 377 across, standing on y = 178, eaves at 102, gable's peak at 254.
/** Ordinary windows: left edge and top. Below each, a strip of cream tile runs to the ground. */
const WINDOWS = [
  [193, 109],
  [305, 109],
  [341, 109],
  [193, 144],
  [305, 144],
  [341, 144],
] as const;
/** Windows in the gable, each pair under a pointed outline in the brick. */
const GABLE_WINDOWS = [
  [232, 109],
  [266, 109],
  [232, 144],
  [266, 144],
] as const;
const PANE = { w: 9, h: 11 };

/** Brick courses, one row every 4 units; above the eaves only the gable has any. */
const COURSES: Row[] = every(78, 172, 4).map((y) => {
  const half = y < 102 ? (36 * (y - 70)) / 32 : 0;
  return half ? [254 - half, 254 + half, y] : [136, 377, y];
});
const BRICK_ROWS = rowsPath(COURSES);
/** Joints between bricks are the dashes of a thick line, so a wall is one short path. */
const JOINTS = [0, 1].map((odd) =>
  rowsPath(COURSES.filter((_, i) => i % 2 === odd).map(([a, b, y]) => [a + odd * 4, b, y + 2])),
);
/** The cream front starts at the corner and steps down towards the brick. */
const STEPPED = 'M136 178V115L143 121H156V128H171V135H186V178z';
const TILE_ROWS = rowsPath(
  every(121, 173, 4).map((y) => [136, y < 128 ? 156 : y < 135 ? 171 : 186, y]),
);

// Everything that runs north, like Russell Street, heads for one point on the horizon.
const VANISH = { x: 231, y: 146 };
/** The height at x of a line to that point; `slope` is how steeply it gets there. */
const away = (x: number, slope: number) => VANISH.y - slope * (VANISH.x - x);
const HALL = { from: -150, to: 140, eaves: 0.25, ridge: 0.325, foot: -0.084 };
/** The hall's nearer end faces 1st Street. */
const HALL_END = -212;

/** Upright windows on a wall that runs away: they narrow and close up with distance. */
function hallWindows(left: number) {
  const plain: string[] = [];
  const lit: string[] = [];
  const near = 1 / (VANISH.x - HALL.from);
  const far = 1 / (VANISH.x - HALL.to);
  const at = (t: number) => VANISH.x - 1 / (near + (far - near) * t);
  const columns = 26;
  for (let col = 0; col < columns; col++) {
    const x1 = at((col + 0.3) / columns);
    const x2 = at((col + 0.68) / columns);
    if (x2 < left) continue;
    for (let floor = 0; floor < 5; floor++) {
      const top = HALL.eaves - 0.022 - floor * 0.062;
      const low = top - 0.036;
      const d = `M${n(x1)} ${n(away(x1, top))}L${n(x2)} ${n(away(x2, top))}V${n(away(x2, low))}L${n(x1)} ${n(away(x1, low))}z`;
      ((col * 5 + floor * 3) % 7 < 2 ? lit : plain).push(d);
    }
  }
  return { plain: plain.join(''), lit: lit.join('') };
}

export type SkylineOptions = {
  phase: SkyPhase;
  /** Snow is falling at the masjid. */
  snow: boolean;
  /** Tonight's lit part of the moon, centred on 0,0 (see moonTerminator); null hides it. */
  moon: { path: string; color: string } | null;
  width: number;
  /** Room under the street for the tab bar that floats over it. */
  below: number;
};

export const MOON_RADIUS = 13;
const MOON_X = 345;
const MOON_Y = 26;

const scaleFor = (width: number) => Math.min(width, GROW_TO) / ART_WIDTH;

export const skylineHeight = (width: number, below: number) =>
  Math.round(STREET_Y * scaleFor(width) + STREET_SHOWN + below);

export function skylineSvg({ phase, snow, moon, width, below }: SkylineOptions): string {
  const look = LOOKS[phase];
  const c = COLORS[look];
  const lawn = snow ? c.snow : c.lawn;
  const lawnFar = snow ? c.snow : c.lawnFar;
  const scale = scaleFor(width);
  const height = skylineHeight(width, below);
  const w = width / scale;
  const h = height / scale;
  // Wide windows show more lawn and street on both sides; the building stays in the middle.
  const left = Math.min(ART_WIDTH / 2 - w / 2, 0);
  const right = left + w;

  const ink = `stroke="${c.line}" stroke-width="0.9"`;
  const fill = (d: string, color: string, extra = '') =>
    `<path d="${d}" fill="${color}" ${extra}/>`;
  const shape = (d: string, color: string) => fill(d, color, ink);
  const stroke = (d: string, color: string, size: number, extra = '') =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${size}" ${extra}/>`;
  const glow = (x: number, y: number, r: number, level = 1) =>
    c.lights
      ? `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#glow)" opacity="${c.lights * level}"/>`
      : '';
  const lamp = (x: number, y: number, r: number) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.lamp}" ${ink}/>`;
  const pine = (x: number, y: number, s: number) =>
    shape(
      `M${x - 6 * s} ${y}Q${x - 4 * s} ${y - 16 * s} ${x} ${y - 24 * s}Q${x + 4 * s} ${y - 16 * s} ${x + 6 * s} ${y}z`,
      c.pine,
    );
  const rect = (x: number, y: number, rw: number, rh: number) =>
    `M${n(x)} ${n(y)}h${n(rw)}v${n(rh)}h${n(-rw)}z`;
  const dots = (at: number[][], color: string, size: number) =>
    stroke(at.map(([x, y]) => `M${x} ${y}h.1`).join(''), color, size);
  const allWindows = [...WINDOWS, ...GABLE_WINDOWS];
  const eaves = 'M134 103H218M290 103H379';
  const gable = 'M214 105.5L254 69L294 105.5';
  const masjid = [
    // The low slate roof either side of the gable.
    shape('M140 98H368L378 103H134z', snow ? c.snow : c.roof),
    shape('M136 178V103H377V178z', c.brick),
    shape('M218 178V102L254 70L290 102V178z', c.brick),
    stroke(BRICK_ROWS, c.line, 0.35, 'opacity="0.28"'),
    ...JOINTS.map(
      (d) =>
        `<path d="${d}" fill="none" stroke="${c.line}" stroke-width="4" stroke-linecap="butt" stroke-dasharray="0.35 7.65" opacity="0.28"/>`,
    ),
    // Cream tile: strips under the windows, the gable's corners, the end wall and the foot.
    fill(
      WINDOWS.map(([x, y]) => rect(x, y + PANE.h, PANE.w, y > 130 ? 17 : 24)).join('') +
        rect(219, 104, 5.5, 74) +
        rect(283.5, 104, 5.5, 74) +
        rect(371, 105, 5.6, 73) +
        rect(186, 172, 190, 5.6),
      c.cream,
    ),
    stroke('M186 172H377', c.line, 0.5, 'opacity="0.5"'),
    // Pointed outlines in the brick over the gable's windows.
    stroke(
      [232, 266].map((x) => `M${x - 2} 172V104L${x + 4.5} 95L${x + 11} 104V172`).join(''),
      c.line,
      0.6,
      'opacity="0.55"',
    ),
    // The stepped cream front, tile by tile.
    shape(STEPPED, c.cream),
    stroke(TILE_ROWS, c.line, 0.35, 'opacity="0.35"'),
    `<path d="${TILE_ROWS}" transform="translate(0 2)" fill="none" stroke="${c.line}" stroke-width="4" stroke-linecap="butt" stroke-dasharray="0.35 3.65" opacity="0.35"/>`,
    // Windows: frame, sill, light and a curtain's edge.
    shape(allWindows.map(([x, y]) => rect(x, y, PANE.w, PANE.h)).join(''), c.window),
    stroke(allWindows.map(([x, y]) => `M${x + 4.5} ${y}v11`).join(''), c.line, 0.7),
    stroke(
      allWindows.map(([x, y]) => `M${x + 1.8} ${y + 1.8}v7.4`).join(''),
      c.trim,
      0.7,
      'opacity="0.6"',
    ),
    stroke(allWindows.map(([x, y]) => `M${x - 0.8} ${y + 12}h10.6`).join(''), c.brickShade, 1.5),
    // The glass block window over the door.
    shape(rect(161, 109, 11, 6), c.window),
    stroke('M161 111h11M161 113h11M163.8 109v6M166.5 109v6M169.2 109v6', c.trim, 0.4),
    shape(rect(249.5, 86, 9, 4.5), c.trim),
    // The porch on the corner: beam, pillar, sign, bench and the two wooden doors.
    shape(rect(140, 147, 40, 31), c.porch),
    fill('M140 147H180L166 157V178H140z', c.line, 'opacity="0.14"'),
    shape(rect(135, 143, 47, 4), c.trim),
    shape(rect(136, 147, 4, 31), c.trim),
    shape(rect(144, 151.5, 14, 6), c.sign),
    stroke('M146 153.500h10M147 155.600h8', c.iron, 0.6),
    stroke('M145 171h10M145 168.500h10M146 167v10M154 167v10', c.iron, 0.8),
    shape(rect(162, 152, 14, 26), c.door),
    stroke('M169 152V178M167.8 164.500v3.500M170.2 164.500v3.5', c.line, 0.6),
    stroke('M166 156v5M172 156v5', c.iron, 1),
    // Gutters, eaves and downpipes.
    stroke(eaves + gable, c.line, 5),
    stroke(eaves + gable, snow ? c.snow : c.trim, 3.5),
    stroke('M220 105.500L254 74.500L288 105.5', c.cream, 1.8),
    stroke('M217 106V176M291.5 106V176', c.line, 2.2),
    stroke('M217 106V176M291.5 106V176', c.trim, 1.3),
    // Lamps on the wall.
    stroke('M226 133h4M296 133h4M328 134h4', c.iron, 1.6),
    glow(166, 164, 32, 0.9),
    glow(237, 114, 19, 0.6),
    glow(271, 114, 19, 0.6),
    glow(327, 122, 26, 0.35),
    glow(198, 118, 18, 0.6),
  ];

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
  const roofOf = (color: string) => (snow ? c.snow : color);

  const wall = (from: number, to: number, top: number, low: number) =>
    `M${from} ${n(away(from, top))}L${to} ${n(away(to, top))}V${n(away(to, low))}L${from} ${n(away(from, low))}z`;
  const windows = hallWindows(left);
  // The Purdue hall across Russell Street: five floors of brick under slate, with stone gables.
  const hall = [
    // The ridge starts at the peak of the end wall.
    fill(
      `M-181 12L${HALL.to} ${n(away(HALL.to, HALL.ridge))}V${n(away(HALL.to, HALL.eaves))}L${HALL.from} ${n(away(HALL.from, HALL.eaves))}z`,
      roofOf(c.hallRoof),
    ),
    fill(wall(HALL.from, HALL.to, HALL.eaves, HALL.foot), c.hall),
    // Its further half stands a little taller.
    fill(wall(28, HALL.to, HALL.ridge + 0.05, HALL.eaves), roofOf(c.hallRoof)),
    `<path d="M22 ${n(away(22, HALL.eaves))}L28 ${n(away(28, HALL.ridge + 0.05))}L34 ${n(away(34, HALL.eaves))}" fill="${c.hall}" stroke="${c.stone}" stroke-width="1.6"/>`,
    stroke(
      `M${HALL.from} ${n(away(HALL.from, HALL.eaves))}L${HALL.to} ${n(away(HALL.to, HALL.eaves))}`,
      c.stone,
      1,
    ),
    fill(windows.plain, c.pane),
    fill(windows.lit, look === 'night' ? GLOW : c.pane, look === 'night' ? 'opacity="0.6"' : ''),
    left < HALL.from
      ? // The end that faces 1st Street.
        fill(
          `M${HALL_END} 180V${n(away(HALL.from, HALL.eaves))}L${(HALL_END + HALL.from) / 2} 12L${HALL.from} ${n(away(HALL.from, HALL.eaves))}V180z`,
          c.hall,
        ) +
        fill(rect(HALL.from - 0.5, away(HALL.from, HALL.eaves), 3, 128), c.line, 'opacity="0.12"') +
        stroke(
          `M${HALL_END} ${n(away(HALL.from, HALL.eaves))}L${(HALL_END + HALL.from) / 2} 12L${HALL.from} ${n(away(HALL.from, HALL.eaves))}`,
          c.stone,
          2.4,
        ) +
        [66, 90, 114, 138, 162].map((y) => windowRow(-201, -156, y, 13, 9.4)).join('')
      : '',
  ];
  // West of the hall and east of the masjid, only on windows wide enough to show them.
  const west = left > -215 ? [] : [farTree(-238, 186, 34), farTree(-300, 184, 26)];
  const east =
    right < 396
      ? []
      : [
          fill('M500 170V128H612V170z', c.house),
          fill('M490 128L516 110H596L622 128z', roofOf(c.houseRoof)),
          windowRow(512, 604, 144, 9, 14),
          fill('M398 174V150H470V174z', c.house),
          fill('M394 150L404 140H464L474 150z', roofOf(c.houseRoof)),
          stroke('M410 160H458M410 166H458', c.pane, 0.8),
          farTree(476, 186, 44),
          farTree(650, 184, 30),
        ];

  const balusters = Array.from({ length: 15 }, (_, i) => `M${73.5 + i * 4} 169V180`).join('');

  const parts = [
    moon ? fill(moon.path, moon.color, `transform="translate(${MOON_X} ${MOON_Y})"`) : '',

    // Far treeline, and Purdue's bell tower to the east.
    fill(
      `M${left} 176V148H-40Q-10 138 20 146T80 140T140 148T220 142T300 146T360 138T430 146H${right}V176z`,
      c.far,
      'opacity="0.75"',
    ),
    fill(
      'M309 150V84h3V66h2V58l8-14l8 14v8h2v18h3v66z M318 66v14h2.5v-14z M323.5 66v14h2.5v-14z',
      c.far,
      'fill-rule="evenodd"',
    ),
    fill(`M${left} 170H${right}V203H${left}z`, lawnFar),
    ...hall,
    ...west,
    ...east,
    // Russell Street, running north between the hall and the corner lawn.
    fill(`M${left} 180L-150 178L140 154V203H${left}z`, lawnFar),
    fill('M-210 203L95 166H118L-90 203z', c.road),
    farTree(46, 187, 24, c.blossom),
    fill(`M-90 203L70 174.500Q100 168 140 170H${right}V203z`, lawn),

    ...masjid,

    // Concrete from the doors to the street, with the parking bays in front of the gable.
    fill('M138 178.500H377L392 203H214Q196 190 138 184z', snow ? c.snow : c.sidewalk),
    snow
      ? ''
      : stroke('M236 180L241 191M262 180L269 191M288 180L297 191M314 180L325 191', c.lane, 1),
    ...[277, 298, 312, 333, 349, 366].map((x, i) => pine(x, 181, i % 2 ? 0.6 : 0.8)),
    dots(
      [
        [192, 178],
        [198, 177],
        [211, 178],
      ],
      snow ? c.snow : c.pine,
      8,
    ),

    // The gazebo on the corner.
    `<g transform="translate(6.4 37) scale(0.8)">`,
    glow(102, 160, 58),
    // Wicker chairs inside.
    fill(
      'M80 182V166Q80 161 86 161H96Q101 161 101 166V182z M106 182V166Q106 161 111 161H121Q126 161 126 166V182z',
      c.iron,
      'opacity="0.75"',
    ),
    shape('M60 191V184H144V191z M64 184V182H140V184z', c.wood),
    shape(rect(82, 136, 2.6, 46) + rect(119, 136, 2.6, 46), c.wood),
    stroke(balusters, c.line, 2.4),
    stroke('M70 168H134M70 180.500H134', c.line, 2.8),
    stroke(balusters, c.wood, 1.4),
    stroke('M70 168H134M70 180.500H134', c.wood, 1.7),
    shape(rect(65.5, 136, 4.5, 48) + rect(134, 136, 4.5, 48), c.wood),
    shape('M57 138L60 124H144L147 138z', c.wood),
    fill('M57 138L57.6 135H146.400L147 138z M133 124H144L147 138H134z', c.line, 'opacity="0.16"'),
    shape('M62 124Q65 96 95 92H109Q139 96 142 124z', c.dome),
    fill('M109 92Q139 96 142 124H133Q130 100 109 92z', c.line, 'opacity="0.18"'),
    snow
      ? fill(
          'M65 116Q71 95 95 91.500H109Q133 95 139 116Q127 108 117 112T96 108T78 111T65 116z',
          c.snow,
        )
      : fill('M72 120Q75 101 96 95.500Q83 104 80 120z', c.domeLight, 'opacity="0.8"') +
        stroke('M92 121Q93 103 99 93M116 121Q114 103 106 93', c.line, 0.5, 'opacity="0.3"'),
    shape('M93 92V89.500H111V92z', c.roof),
    shape('M99 89.500Q101.2 85 101.2 80H102.800Q102.8 85 105 89.500z', c.sign),
    stroke('M102 80V74', c.line, 1.2),
    `<circle cx="102" cy="79" r="1.9" fill="${c.sign}" ${ink}/>`,
    fill(
      'M104.5 62.500A6 6 0 1 0 104.5 73.500A4.7 4.7 0 1 1 104.5 62.500z',
      c.crescent,
      'transform="rotate(-35 102 68)"',
    ),
    // String lights, and the round lanterns on their hooks.
    stroke('M70 139Q76 147 83 139Q101 150 120 139Q127 147 134 139', c.line, 0.6),
    dots(
      [
        [73, 142],
        [77, 143.5],
        [80.5, 142],
        [89, 142.5],
        [95, 144.5],
        [101, 145],
        [107, 144.5],
        [114, 142.5],
        [123, 142],
        [127, 143.5],
        [131, 142],
      ],
      c.lamp,
      2,
    ),
    stroke('M65 141H60V144M83 141H88V145M120 141H115V145M139 141H144V144', c.iron, 0.8),
    ...[60, 88, 115, 144].map((x) => glow(x, 148, 11) + lamp(x, 148, 3.3)),
    stroke(
      [60, 88, 115, 144].map((x) => `M${x - 1.2} 145.200v5.600M${x + 1.2} 145.200v5.6`).join(''),
      c.line,
      0.35,
      'opacity="0.6"',
    ),
    pine(54, 193, 1),
    pine(152, 193, 0.8),
    '</g>',

    // The notice board on its two black posts.
    stroke('M125 194V168M139 194V168', c.iron, 1.5),
    dots(
      [
        [125, 167],
        [139, 167],
      ],
      c.iron,
      2.8,
    ),
    shape(rect(127, 169, 10, 15), c.notice),
    stroke('M129 172h6M129 174.500h6M129 177h4M129 179.500h6', c.iron, 0.6, 'opacity="0.6"'),

    // Flower beds.
    snow
      ? ''
      : dots(
          [
            [58, 192],
            [66, 193],
            [84, 192.5],
            [106, 193],
            [118, 192.5],
          ],
          c.pine,
          4.2,
        ) +
        dots(
          [
            [61, 191.5],
            [69, 192.5],
            [87, 192],
            [109, 192],
          ],
          c.yellow,
          2.6,
        ) +
        dots(
          [
            [74, 192.5],
            [79, 193],
            [95, 193],
            [100, 192],
            [121, 192],
          ],
          c.pink,
          2.8,
        ),

    // The young tree: bare while it snows.
    stroke('M22 192V160M22 172L15 164M22 168L29 160', c.line, 1.5),
    snow
      ? stroke('M22 160L18 146M22 160L27 145M15 164L9 154M29 160L36 151', c.line, 0.9)
      : shape(
          'M22 132Q35 134 36 148Q42 160 28 166Q14 170 8 160Q4 146 12 141Q14 133 22 132z',
          c.tree,
        ),

    // 1st Street: sidewalk, curb and road, down behind the tab bar. Russell Street joins it.
    fill(`M${left} 202H-210V210H${left}z M-90 202H${right}V210H-90z`, snow ? c.snow : c.sidewalk),
    fill(`M${left} 210H${right}V${h}H${left}z M-210 202H-90V211H-210z`, c.road),
    stroke(
      `M${left} 202H-210V210H${left}M${right} 202H-90V210H${right}`,
      c.line,
      0.8,
      'opacity="0.7"',
    ),
    `<path d="M${left} 206H-210M-90 206H${right}" fill="none" stroke="${c.line}" stroke-width="7" stroke-linecap="butt" stroke-dasharray="0.6 17.4" opacity="0.3"/>`,
    left < -90
      ? `<path d="M-204 205H-94" stroke="${c.sign}" stroke-width="8" stroke-linecap="butt" stroke-dasharray="6 6" opacity="0.8"/>`
      : '',
    stroke(`M${left} 221.500H${right}M${left} 224.500H${right}`, c.lane, 1.2),
    snow ? stroke(`M-88 212H${right}`, c.snow, 3) : '',
  ];

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} 0 ${w} ${h}" stroke-linecap="round" stroke-linejoin="round">` +
    `<defs><radialGradient id="glow"><stop offset="0" stop-color="${GLOW}" stop-opacity="0.75"/><stop offset="1" stop-color="${GLOW}" stop-opacity="0"/></radialGradient></defs>` +
    `${parts.join('')}</svg>`
  );
}
