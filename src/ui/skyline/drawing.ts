import type { Crowd } from '../../domain/crowd';
import { drawCars, DRIVEWAY, park } from './cars';
import type { SkyPhase } from '../theme';

/**
 * ISGL's own building and the campus around it as a few still SVGs, seen from across 1st Street and laid out from a street
 * photo (April 2026): the brick masjid facing you, its green-domed gazebo on the corner, and the
 * Purdue hall running away along Russell Street. Pure text, so the phone apps (Skia) and the web
 * (an image) draw exactly the same picture. Only the colours change. It comes in layers so that
 * the far campus can move against the masjid and the trees can sway; nothing is redrawn for that.
 *
 * Directions are from OpenStreetMap, looking north from 1st Street: Honors College South along
 * Russell Street with Windsor Halls behind it, Mackey Arena almost straight behind the masjid, and
 * the University Street garage, the Bell Tower and the Math building to the east. From the real
 * sidewalk the masjid and Honors hide Mackey and Windsor, so both are drawn raised and nudged
 * sideways to where there is room for them.
 *
 * Depth comes from one light, high on the left in front of the building: whatever stands forward
 * (the gable, the cream corner, the eaves, the gazebo) shades what is behind it and to its right.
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
  /** Shadows, and how strong they are; sunlit edges. */
  shade: string;
  depth: number;
  light: string;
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
    shade: '#14183A',
    depth: 0.3,
    light: '#FFFFFF',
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
    shade: '#2A0F33',
    depth: 0.34,
    light: '#FFE3B0',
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
    shade: '#060A1E',
    depth: 0.42,
    light: '#9FB2EC',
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
const n2 = (v: number) => String(Math.round(v * 100) / 100);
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
/** The pines along the wall: where, and how big. */
const PINES = [
  [277, 0.8],
  [298, 0.6],
  [312, 0.8],
  [333, 0.6],
  [349, 0.8],
  [366, 0.6],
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
  /** Any number: decides where cars are parked. */
  cars: number;
  /** Decides how many of them are there. */
  crowd: Crowd;
};

export type SkylineLayer = {
  key: 'far' | 'masjid' | 'treesBehind' | 'front' | 'treesFront';
  svg: string;
  /** Where the layer sits in the picture; it is always as wide as the window. */
  top: number;
  height: number;
  /** Trees lean from this height, measured from the layer's top. */
  ground?: number;
};

export const MOON_RADIUS = 13;
const MOON_X = 345;
const MOON_Y = 26;

const scaleFor = (width: number) => Math.min(width, GROW_TO) / ART_WIDTH;

export const skylineHeight = (width: number, below: number) =>
  Math.round(STREET_Y * scaleFor(width) + STREET_SHOWN + below);

/** Back to front. */
export function skylineLayers({
  phase,
  snow,
  moon,
  width,
  below,
  cars,
  crowd,
}: SkylineOptions): SkylineLayer[] {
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
  const shade = (d: string, level = 1) => fill(d, c.shade, `opacity="${n2(c.depth * level)}"`);
  const light = (d: string, level: number) =>
    fill(d, c.light, `opacity="${n2(look === 'night' ? level / 2 : level)}"`);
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
  /** The side of a pine that faces away from the light. */
  const pineShade = (x: number, y: number, s: number) =>
    `M${x} ${n(y - 24 * s)}Q${n(x + 4 * s)} ${n(y - 16 * s)} ${n(x + 6 * s)} ${y}H${n(x - s)}Q${n(x + 2 * s)} ${n(y - 12 * s)} ${x} ${n(y - 24 * s)}z`;
  const rect = (x: number, y: number, rw: number, rh: number) =>
    `M${n(x)} ${n(y)}h${n(rw)}v${n(rh)}h${n(-rw)}z`;
  const dots = (at: number[][], color: string, size: number) =>
    stroke(at.map(([x, y]) => `M${x} ${y}h.1`).join(''), color, size);
  const allWindows = [...WINDOWS, ...GABLE_WINDOWS];
  const eaves = 'M134 103H218M290 103H379';
  const gable = 'M214 105.5L254 69L294 105.5';
  const masjid = [
    // The low slate roof either side of the gable.
    shape('M143 94H365L378 103H134z', snow ? c.snow : c.roof),
    shape('M136 178V103H377V178z', c.brick),
    // The wall turns away from the light towards its far end.
    fill('M136 178V103H377V178z', 'url(#wall)'),
    // The gable stands forward, so its foot is nearer.
    shape('M218 180.5V102L254 70L290 102V180.5z', c.brick),
    stroke(BRICK_ROWS, c.line, 0.35, 'opacity="0.28"'),
    ...JOINTS.map(
      (d) =>
        `<path d="${d}" fill="none" stroke="${c.line}" stroke-width="4" stroke-linecap="butt" stroke-dasharray="0.35 7.65" opacity="0.28"/>`,
    ),
    // Cream tile: strips under the windows, the gable's corners, the end wall and the foot.
    fill(
      WINDOWS.map(([x, y]) => rect(x, y + PANE.h, PANE.w, y > 130 ? 17 : 24)).join('') +
        rect(218.5, 104, 6, 76) +
        rect(283.5, 104, 6, 76) +
        rect(371, 105, 5.6, 73) +
        rect(186, 172, 190, 5.6) +
        rect(218.5, 172, 71, 8),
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
    // The stepped cream front, tile by tile, and its shadow on the brick.
    shade('M143 118H161V132H176V139H191V178H143z'),
    shape(STEPPED, c.cream),
    stroke(TILE_ROWS, c.line, 0.35, 'opacity="0.35"'),
    `<path d="${TILE_ROWS}" transform="translate(0 2)" fill="none" stroke="${c.line}" stroke-width="4" stroke-linecap="butt" stroke-dasharray="0.35 3.65" opacity="0.35"/>`,
    // Windows: frame, sill, light and a curtain's edge.
    shape(allWindows.map(([x, y]) => rect(x, y, PANE.w, PANE.h)).join(''), c.window),
    stroke(allWindows.map(([x, y]) => `M${x + 4.5} ${y}v11`).join(''), c.line, 0.7),
    stroke(
      allWindows.map(([x, y]) => `M${x + 7.4} ${y + 2.4}v7`).join(''),
      c.trim,
      0.7,
      'opacity="0.6"',
    ),
    stroke(allWindows.map(([x, y]) => `M${x - 0.8} ${y + 12}h10.6`).join(''), c.trim, 1.5),
    // The glass sits back in the wall, and the sills stand out from it.
    shade(
      allWindows
        .map(([x, y]) => `M${x} ${y}h9v2.4h-6.6v8.6h-2.4z${rect(x, y + 12.8, 10.4, 1.7)}`)
        .join(''),
      look === 'day' ? 1.3 : 0.6,
    ),
    // The glass block window over the door.
    shape(rect(161, 109, 11, 6), c.window),
    stroke('M161 111h11M161 113h11M163.8 109v6M166.5 109v6M169.2 109v6', c.trim, 0.4),
    shape(rect(249.5, 86, 9, 4.5), c.trim),
    // The porch on the corner: beam, pillar, sign, bench and the two wooden doors.
    // Set back into the building, so its left side and its floor show.
    shape(rect(140, 147, 40, 31), c.porch),
    fill('M140 178L149 174.5H180V178z', snow ? c.snow : c.sidewalk),
    shade('M140 147H149V174.5L140 178z', 1.2),
    shade('M140 147H180V152.500H149V174.500H140z', 0.8),
    stroke('M149 152V174.500H180', c.line, 0.5, 'opacity="0.5"'),
    shape(rect(150.5, 154, 10.5, 5), c.sign),
    stroke('M152 155.700h7.5M152.800 157.400h6', c.iron, 0.5),
    stroke('M151 169h9M151 166.500h9M152 165v10M159 165v10', c.iron, 0.8),
    shape(rect(163.5, 152.5, 13, 22), c.door),
    stroke('M170 152.500V174.500M168.8 163v3.500M171.2 163v3.5', c.line, 0.6),
    stroke('M167 156v5M173 156v5', c.iron, 1),
    // The beam and its pillar stand out in front.
    shape(rect(135, 143, 47, 4), c.trim),
    shape(rect(136, 147, 4, 31), c.trim),
    // Shadows of the eaves, the gable and the downpipes.
    shade(
      `${rect(136, 105, 82, 5)}M218 106L254 74L290 106V112L254 80L218 112z` +
        `M290 104L302 113V178H290z${rect(302, 105, 75, 5)}${rect(218, 112, 2.6, 64)}`,
    ),
    // Gutters, eaves and downpipes.
    stroke(eaves + gable, c.line, 5),
    stroke(eaves + gable, snow ? c.snow : c.trim, 3.5),
    stroke('M220 105.500L254 74.500L288 105.5', c.cream, 1.8),
    stroke('M217 106V176M291.5 106V176', c.line, 2.2),
    stroke('M217 106V176M291.5 106V176', c.trim, 1.3),
    // Where the walls meet the ground.
    shade('M186 176H218V178.500H290V176H377V178H291V180.500H217V178H186z', 0.8),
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
  const recess = `stroke="${c.shade}" stroke-width="0.7" stroke-opacity="${n2(c.depth)}"`;
  // Honors College South across Russell Street: five floors of brick under slate, with stone gables.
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
    // This side faces away from the light, darkest right under the roof.
    shade(wall(HALL.from, HALL.to, HALL.eaves, HALL.foot), 0.3),
    shade(wall(HALL.from, HALL.to, HALL.eaves, HALL.eaves - 0.016), 0.8),
    shade(
      `M28 ${n(away(28, HALL.ridge + 0.05))}L34 ${n(away(34, HALL.eaves))}H42L31 ${n(away(31, HALL.ridge + 0.05))}z`,
      0.6,
    ),
    // The dark edge sets the glass back into the wall.
    fill(windows.plain, c.pane, recess),
    fill(
      windows.lit,
      look === 'night' ? GLOW : c.pane,
      look === 'night' ? 'opacity="0.6"' : recess,
    ),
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
  const wideTrees = left > -215 ? [] : [farTree(-238, 186, 34), farTree(-322, 184, 26)];
  const east =
    right < 396
      ? []
      : [
          fill('M500 170V128H612V170z', c.house),
          fill('M490 128L516 110H596L622 128z', roofOf(c.houseRoof)),
          // From here their west sides show too, and those catch the light.
          shade(`M512 128H612V170H512z${rect(500, 128, 112, 3)}`, 0.45),
          shade('M516 110H596L622 128H512z', 0.4),
          windowRow(522, 606, 144, 9, 14),
          fill('M398 174V150H470V174z', c.house),
          fill('M394 150L404 140H464L474 150z', roofOf(c.houseRoof)),
          shade(`M406 150H470V174H406z${rect(398, 150, 72, 2.5)}`, 0.45),
          shade('M404 140H464L474 150H406z', 0.4),
          stroke('M412 160H462M412 166H462', c.pane, 0.8),
        ];

  if (right >= 396) wideTrees.push(farTree(476, 186, 44), farTree(650, 184, 30));

  const balusters = Array.from({ length: 15 }, (_, i) => `M${73.5 + i * 4} 169V180`).join('');

  /** A stretch of Windsor Halls: Tudor brick, stone-edged gables and tall chimneys. */
  const windsor = (
    [from, to]: [number, number],
    [ridge, eaves, foot]: [number, number, number],
    gables: [x: number, half: number, peak: number][],
    chimneys: number[],
    rows: number[],
  ) => [
    fill(
      chimneys.map((x) => rect(x, ridge - 9, 4, 14)).join('') +
        rect(from, eaves, to - from, foot - eaves),
      c.hall,
    ),
    stroke(chimneys.map((x) => `M${x - 0.5} ${ridge - 9}h5`).join(''), c.stone, 1.4),
    fill(
      `M${from - 1.5} ${eaves}L${from + 4} ${ridge}H${to - 4}L${to + 1.5} ${eaves}z`,
      roofOf(c.hallRoof),
    ),
    // The roof's edge and the chimneys shade what is behind them.
    shade(
      rect(from, eaves, to - from, 2.4) +
        chimneys.map((x) => rect(x + 2.4, ridge - 8, 1.6, 9)).join(''),
    ),
    ...rows.map((y) => windowRow(from + 3, to - 2, y, 4.4, 4.2)),
    // Every gable stands forward, so it throws a shadow on the roof and wall beside it.
    shade(
      gables
        .map(([x, g, top]) => `M${x} ${top}L${n(x + g * 1.45)} ${eaves}V${foot}H${x}z`)
        .join(''),
    ),
    fill(
      gables
        .map(([x, g, top]) => `M${x - g} ${foot}V${eaves}L${x} ${top}L${x + g} ${eaves}V${foot}z`)
        .join(''),
      c.hall,
    ),
    // The side of each wing that is turned from the light.
    shade(
      gables.map(([x, g]) => rect(x + g * 0.72, eaves - 1, g * 0.28, foot - eaves + 1)).join(''),
      0.8,
    ),
    stroke(
      gables
        .map(([x, g, top]) => `M${x - g} ${eaves}L${x} ${top}L${x + g} ${eaves}M${x} ${top}v-2.5`)
        .join(''),
      snow ? c.snow : c.stone,
      1.3,
    ),
    // A pair of stone-framed windows in every gable, floor by floor.
    fill(
      gables
        .flatMap(([x]) => [eaves - 3, ...rows].map((y) => rect(x - 2.7, y - 2.7, 5.4, 5.4)))
        .join(''),
      c.stone,
    ),
    fill(
      gables
        .flatMap(([x]) =>
          [eaves - 3, ...rows].map(
            (y) => rect(x - 2, y - 2, 1.7, 4) + rect(x + 0.3, y - 2, 1.7, 4),
          ),
        )
        .join(''),
      look === 'night' ? GLOW : c.pane,
    ),
  ];

  /** Mackey Arena: a round hall under a low aluminium dome. */
  const mackey = [
    fill('M289 98V83Q331 88 373 83V98z', c.stone),
    look === 'day'
      ? ''
      : fill('M289 90V86Q331 91 373 86V90Q331 95 289 90z', GLOW, 'opacity="0.55"'),
    // The piers close up towards the sides, because the wall is round.
    stroke(
      [292, 297, 304, 312.5, 321.5, 331, 340.5, 349.5, 358, 365, 370]
        .map((x) => `M${x} 84V98`)
        .join(''),
      c.hall,
      2,
    ),
    // Deep gaps beside the piers, a shadow under the rim, and a wall that curves out of the light.
    stroke(
      [294, 299.2, 306.4, 315, 324, 333.5, 343, 351.8, 360, 366.8]
        .map((x) => `M${x} 86V98`)
        .join(''),
      c.shade,
      2.4,
      `stroke-linecap="butt" opacity="${n2(c.depth * 1.2)}"`,
    ),
    shade('M289 83Q331 89 373 83V87Q331 93.500 289 87z', 1.3),
    fill('M289 98V83Q331 88 373 83V98z', 'url(#wall)'),
    fill('M288 81Q331 55 374 81Q331 87 288 81z', snow ? c.snow : c.houseRoof),
    snow ? '' : fill('M288 81Q331 55 374 81Q331 87 288 81z', 'url(#dome)'),
    stroke(
      'M331 68V84M331 68Q312 70 303 82.500M331 68Q350 70 359 82.500M331 68Q301 71 291 81M331 68Q361 71 371 81',
      c.shade,
      0.6,
      'opacity="0.3"',
    ),
    light('M297 77Q312 66 329 68.5Q308 71 302 79z', 0.35),
    shade('M331 68Q360 71 374 81Q352 85 338 84.500Q356 78 331 68z', 0.5),
    stroke('M286 81.500Q331 88 376 81.5', c.house, 3),
    shade('M352 88Q364 87 373 84V98H352z', 0.7),
  ];

  /** The Bell Tower: brick, then white with a clock, an open belfry and a pointed roof. */
  const bellTower = [
    fill(rect(643, 104, 10, 74), c.hall),
    fill(
      `${rect(642, 102.5, 12, 2)}${rect(643.5, 90, 9, 13)}${rect(643.5, 77, 9, 3)}${rect(643.5, 79, 1.8, 12)}${rect(647.2, 79, 1.6, 12)}${rect(650.7, 79, 1.8, 12)}${rect(642, 75, 12, 2)}`,
      c.house,
    ),
    fill('M642 75L648 62L654 75z', snow ? c.snow : c.hallRoof),
    stroke('M648 62V56', c.house, 1),
    dots([[648, 96.5]], c.pane, 5.4),
    dots([[648, 96.5]], look === 'night' ? GLOW : c.snow, 4.2),
    stroke('M648 96.500V94.800M648 96.500H649.3', c.iron, 0.5),
    // The belfry is open: dark inside, with the bell hanging in it.
    fill(`${rect(645.3, 80, 1.9, 10)}${rect(648.8, 80, 1.9, 10)}`, c.iron, 'opacity="0.75"'),
    dots([[648, 85]], c.iron, 2.4),
    light(`${rect(643, 104.5, 2, 73.5)}M648 62L642 75H645z`, 0.3),
    // Shadows under the ledges, and the side away from the light.
    shade(`${rect(643, 104.5, 10, 2.4)}${rect(643.5, 77, 9, 1.4)}`),
    shade(`${rect(649, 104, 4, 74)}M648 62L654 75H649z${rect(649.5, 90, 3, 12.5)}`, 1.1),
  ];

  const wideEast = right >= 396;
  const far = [
    fill(
      `M${left} 182V148H-40Q-10 138 20 146T80 140T140 148T220 142T300 146T360 138T430 146Q520 136 610 145T${n(Math.max(right, 640))} 146V182z`,
      c.far,
      'opacity="0.75"',
    ),
    // A little haze, so distance reads as distance.
    '<g opacity="0.88">',
    ...windsor(
      [98, 206],
      [73, 85, 150],
      [
        [110, 6, 73],
        [141, 9, 66],
        [172, 6, 73],
        [192, 6, 73],
      ],
      [123, 156],
      [90.5],
    ),
    ...mackey,
    ...(left < HALL_END - 20
      ? windsor(
          [-500, -236],
          [78, 96, 180],
          [
            [-254, 11, 74],
            [-300, 16, 62],
            [-346, 11, 74],
            [-392, 11, 74],
            [-440, 16, 62],
          ],
          [-278, -326, -414],
          [108, 125, 142, 159],
        )
      : []),
    ...(wideEast
      ? [
          // The University Street garage: open concrete decks.
          fill(`${rect(404, 119, 100, 60)}M404 119L390 121.2V178H404z`, c.stone),
          light('M404 119L390 121.2V178H404z', 0.25),
          shade(rect(404, 119, 100, 60), 0.35),
          stroke('M407 126H501M407 135H501M407 144H501', c.pane, 4, 'opacity="0.7"'),
          // Each deck shades the cars under it, and its floor line runs back along the side.
          shade('M407 124H501V126H407zM407 133H501V135H407zM407 142H501V144H407z', 1.4),
          stroke(
            'M392 128.300L402 127M392 136.700L402 136M392 144.800L402 144.6',
            c.pane,
            3,
            'opacity="0.6"',
          ),
          fill(rect(476, 112, 12, 40), c.hall),
          shade(`${rect(484, 112, 4, 40)}${rect(488, 119, 5, 33)}`, 0.8),
        ]
      : []),
    ...(right > 640 ? bellTower : []),
    ...(right > 680
      ? [
          // The Math building: ten floors of concrete.
          fill(`${rect(684, 66, 124, 114)}M684 66L660 70.200V178L684 180z`, c.stone),
          light('M684 66L660 70.200V178L684 180z', 0.25),
          shade(rect(684, 66, 124, 114), 0.4),
          // The windows on its west side, closing up as they run back.
          stroke(
            every(76, 148, 12)
              .flatMap((y) =>
                [665, 671, 678].map((x) => `M${x} ${n(146 + ((y - 146) * (x - 231)) / 453)}h2.6`),
              )
              .join(''),
            c.pane,
            5,
            'stroke-linecap="butt"',
          ),
          shade(
            every(76, 148, 12)
              .map((y) => rect(690, y - 3.8, 114, 1.5))
              .join(''),
            0.9,
          ),
          ...every(76, 148, 12).map((y) => windowRow(690, 804, y, 6, 3.4)),
        ]
      : []),
    '</g>',
  ];

  const parts = [
    moon ? fill(moon.path, moon.color, `transform="translate(${MOON_X} ${MOON_Y})"`) : '',

    fill(`M${left} 170H${right}V203H${left}z`, lawnFar),
    ...hall,
    ...east,
    // Russell Street, running north between the hall and the corner lawn.
    fill(`M${left} 180L-150 178L140 154V203H${left}z`, lawnFar),
    fill('M-210 203L95 166H118L-90 203z', c.road),
    fill(`M-90 203L70 174.500Q100 168 140 170H${right}V203z`, lawn),

    ...masjid,

    // Concrete from the doors to the street, with the parking bays in front of the gable.
    fill(
      'M138 178.500H217.500V181H290.500V178.500H377L392 203H214Q196 190 138 184z',
      snow ? c.snow : c.sidewalk,
    ),
    // The building's own shadow at its foot.
    shade(
      'M186 178.500H217.500V181H290.500V178.500H377L380 183H298L294 185.500H222L219 182H188z',
      0.55,
    ),
    snow
      ? ''
      : stroke('M236 180L241 191M262 180L269 191M288 180L297 191M314 180L325 191', c.lane, 1),
    shade(
      PINES.map(([x, s]) => `M${x - 5 * s} 181H${n(x + 5 * s)}L${n(x + 17 * s)} 184H${x}z`).join(
        '',
      ),
    ),
    dots(
      [
        [192, 178],
        [198, 177],
        [211, 178],
      ],
      snow ? c.snow : c.pine,
      8,
    ),
  ];

  const treesBehind = [
    ...wideTrees,
    farTree(46, 181, 20, c.blossom),
    ...PINES.map(([x, s]) => pine(x, 181, s)),
    shade(PINES.map(([x, s]) => pineShade(x, 181, s)).join('')),
  ];

  const front = [
    // The gazebo on the corner.
    `<g transform="translate(6.4 37) scale(0.8)">`,
    shade('M58 191H146L186 186L160 183H70z M148 193H157L170 190H152z', 0.9),
    glow(102, 160, 58),
    // The floor, and the shaded far side.
    fill('M68 183L80 176H124L136 183z', c.wood),
    shade('M68 183L80 176H124L136 183z', 0.9),
    // Wicker chairs inside.
    fill(
      'M80 182V166Q80 161 86 161H96Q101 161 101 166V182z M106 182V166Q106 161 111 161H121Q126 161 126 166V182z',
      c.iron,
      'opacity="0.75"',
    ),
    shape('M60 191V184H144V191z M64 184V182H140V184z', c.wood),
    shape(rect(82, 136, 2.6, 46) + rect(119, 136, 2.6, 46), c.wood),
    shade(rect(82, 136, 2.6, 41) + rect(119, 136, 2.6, 41), 1.3),
    stroke(balusters, c.line, 2.4),
    stroke('M70 168H134M70 180.500H134', c.line, 2.8),
    stroke(balusters, c.wood, 1.4),
    stroke('M70 168H134M70 180.500H134', c.wood, 1.7),
    shape(rect(65.5, 136, 4.5, 48) + rect(134, 136, 4.5, 48), c.wood),
    shape('M57 138L60 124H144L147 138z', c.wood),
    // The roof has eight sides: one catches the light and one is turned from it. It shades the
    // tops of the posts, and each post and step has a shaded edge.
    light('M57 138L60 124H72L70 138z M64 182H140V184H64z', 0.28),
    shade(
      `M133 124H144L147 138H134z${rect(65.5, 138, 73, 3.5)}${rect(68.4, 141.5, 1.6, 42)}${rect(136.9, 141.5, 1.6, 42)}${rect(60, 188.5, 84, 2.5)}`,
    ),
    shape('M62 124Q65 96 95 92H109Q139 96 142 124z', c.dome),
    // Ribs that close up towards the edge, and shading that wraps round, make it a dome.
    stroke(
      'M75 122Q78 100 97 93M90 122Q91 102 100 93M114 122Q113 102 104 93M129 122Q126 100 107 93',
      c.shade,
      0.6,
      'opacity="0.4"',
    ),
    fill('M62 124Q65 96 95 92H109Q139 96 142 124z', 'url(#dome)'),
    snow
      ? fill(
          'M65 116Q71 95 95 91.500H109Q133 95 139 116Q127 108 117 112T96 108T78 111T65 116z',
          c.snow,
        ) + shade('M109 91.5Q133 95 139 116Q131 110 124 110Q124 98 109 91.5z', 0.4)
      : fill('M72 120Q75 101 96 95.500Q83 104 80 120z', c.domeLight, 'opacity="0.55"'),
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
    shade(pineShade(54, 193, 1) + pineShade(152, 193, 0.8)),
    '</g>',

    // The notice board on its two black posts.
    shade('M124 194.500H140L152 191.500H137z', 0.8),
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

    // The young tree's shadow.
    shade('M21 192.500H24L36 189.500Q50 185 58 188T40 191.500z', snow ? 0.4 : 0.9),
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
    // The curb's face.
    shade(`M${left} 210.400H-210V213H${left}zM-90 210.400H${right}V213H-90z`, 0.9),
    // The driveway: the curb drops, and the lot runs down over the sidewalk to the street.
    fill(
      `M${DRIVEWAY.from + 5} 201.5H${DRIVEWAY.to - 5}L${DRIVEWAY.to} 213.2H${DRIVEWAY.from}z`,
      snow ? c.road : c.sidewalk,
    ),
    shade(
      `M${DRIVEWAY.from + 1} 210.4H${DRIVEWAY.to - 1}L${DRIVEWAY.to} 213.2H${DRIVEWAY.from}z`,
      0.3,
    ),
    stroke(
      `M${DRIVEWAY.from + 5} 202L${DRIVEWAY.from} 213M${DRIVEWAY.to - 5} 202L${DRIVEWAY.to} 213`,
      c.line,
      0.8,
      'opacity="0.7"',
    ),
    stroke(`M${left} 221.500H${right}M${left} 224.500H${right}`, c.lane, 1.2),
    snow ? stroke(`M-88 212H${DRIVEWAY.from - 2}M${DRIVEWAY.to + 2} 212H${right}`, c.snow, 3) : '',
    ...drawCars(
      park(cars, crowd, left, right),
      {
        tint: c.shade,
        amount: { day: 0, golden: 0.22, night: 0.55 }[look],
        glass: look === 'day' ? '#3B4C63' : look === 'golden' ? '#5B4A5E' : '#141C3A',
        dark: c.iron,
        rim: c.hallRoof,
        line: c.line,
        shade: c.shade,
        depth: c.depth,
        light: c.light,
        snow: snow ? c.snow : null,
      },
      VANISH,
    ),
  ];

  // The young tree on the corner: bare while it snows.
  const treesFront = [
    stroke('M22 192V160M22 172L15 164M22 168L29 160', c.line, 1.5),
    snow
      ? stroke('M22 160L18 146M22 160L27 145M15 164L9 154M29 160L36 151', c.line, 0.9)
      : shape(
          'M22 132Q35 134 36 148Q42 160 28 166Q14 170 8 160Q4 146 12 141Q14 133 22 132z',
          c.tree,
        ) +
        shade(
          'M29 136Q35 140 36 148Q42 160 28 166Q18 169 11 164Q25 163 28 152Q31 144 29 136z',
          0.8,
        ) +
        light('M15 139Q18 134 24 135Q17 140 14 150Q10 145 15 139z', 0.3),
  ];

  const gradients = {
    glow: `<radialGradient id="glow"><stop offset="0" stop-color="${GLOW}" stop-opacity="0.75"/><stop offset="1" stop-color="${GLOW}" stop-opacity="0"/></radialGradient>`,
    dome: `<radialGradient id="dome" cx="0.32" cy="0.3" r="0.8"><stop offset="0" stop-color="${c.light}" stop-opacity="${look === 'night' ? 0.12 : 0.28}"/><stop offset="0.4" stop-color="${c.shade}" stop-opacity="0"/><stop offset="1" stop-color="${c.shade}" stop-opacity="${n2(c.depth * 1.9)}"/></radialGradient>`,
    wall: `<linearGradient id="wall"><stop offset="0.3" stop-color="${c.shade}" stop-opacity="0"/><stop offset="1" stop-color="${c.shade}" stop-opacity="${n2(c.depth * 0.8)}"/></linearGradient>`,
  };
  /** The strip of the picture from y = `from` to `to`, with only the gradients it uses. */
  const layer = (
    key: SkylineLayer['key'],
    shapes: string[],
    from: number,
    to: number,
    ground?: number,
  ): SkylineLayer => {
    const body = shapes.join('');
    const defs = Object.entries(gradients)
      .filter(([id]) => body.includes(`url(#${id})`))
      .map(([, d]) => d)
      .join('');
    const tall = (to - from) * scale;
    return {
      key,
      svg:
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${tall}" viewBox="${left} ${from} ${w} ${to - from}" stroke-linecap="round" stroke-linejoin="round">` +
        `<defs>${defs}</defs>${body}</svg>`,
      top: from * scale,
      height: tall,
      ground: ground === undefined ? undefined : (ground - from) * scale,
    };
  };
  return [
    layer('far', far, 46, 182),
    layer('masjid', parts, 0, h),
    layer('treesBehind', treesBehind, 108, 188, 183),
    layer('front', front, 84, h),
    layer('treesFront', treesFront, 126, 196, 192),
  ];
}
