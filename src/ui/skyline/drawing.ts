import type { SkyPhase } from '../theme';

/**
 * ISGL's own building as one still SVG: the brick masjid, its green-domed gazebo with string
 * lights, Purdue's bell tower far off and the Wabash in front. Pure text, so the phone apps (Skia)
 * and the web (an image) draw exactly the same picture. Only the colours change.
 */

/** The drawing is laid out for a phone this wide, and grows until GROW_TO on wider screens. */
const ART_WIDTH = 390;
const GROW_TO = 560;
/** Where the lawn meets the river, and how much river shows above the tab bar. */
const RIVER_Y = 203;
const RIVER_SHOWN = 28;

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
  river: string;
  ripple: string;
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
    river: '#A8D0EA',
    ripple: '#FFFFFF',
    line: '#0B1B3A',
    lamp: '#FFFFFF',
    snow: '#FFFFFF',
    sign: '#F4F4F0',
    porch: '#C9A874',
    iron: '#1F2937',
    notice: '#BFDCEB',
    yellow: '#E8B93A',
    pink: '#C45FA5',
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
    river: '#EDB49F',
    ripple: '#FFF0DC',
    line: '#2A1B3A',
    lamp: '#FFE2A0',
    snow: '#FFF3EA',
    sign: '#F6E3CF',
    porch: '#B98457',
    iron: '#2B2136',
    notice: '#D9C6BE',
    yellow: '#D99A35',
    pink: '#A84F7E',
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
    river: '#101A40',
    ripple: '#C9D6F5',
    line: '#8FA3D6',
    lamp: '#FFE3A3',
    snow: '#A9B8DC',
    sign: '#C9C3CF',
    porch: '#5C4A50',
    iron: '#0A1022',
    notice: '#50648C',
    yellow: '#7D6A48',
    pink: '#5F4468',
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

/** The masjid is laid out in its own units, standing on y = 176, then placed on the lawn. */
const MASJID = { scale: 1.08, x: -20, y: -12.1 };
/** Ordinary windows: left edge and top. Below each, a strip of cream tile runs to the ground. */
const WINDOWS = [
  [156, 114],
  [237, 114],
  [256.5, 114],
  [338, 116],
  [352, 116],
  [156, 146],
  [237, 146],
  [256.5, 146],
  [338, 146],
  [352, 146],
] as const;
/** Windows in the right gable, each under a pointed outline in the brick. */
const GABLE_WINDOWS = [
  [281, 112],
  [312, 112],
  [281, 146],
  [312, 146],
] as const;
/** The cream brick round the door steps in as it rises: half its width from each height down. */
const STEPS = [
  [140, 31.5],
  [130, 24.5],
  [120, 17.5],
  [110, 10.5],
] as const;
const DOOR_X = 200;

/** Half the width of a gable's wall at height y. */
const gableHalf = (y: number, eaves: number, apex: number, half: number) =>
  y >= eaves ? half : (half * (y - apex)) / (eaves - apex);

/** Brick courses, one row every 4 units, as [from, to, y] for every wall. */
function courses(): [number, number, number][] {
  const rows: [number, number, number][] = [];
  for (let y = 80; y < 170; y += 4) {
    const main = gableHalf(y, 106, 72, 50) - 1;
    const right = gableHalf(y, 104, 70, 30) - 1;
    if (y >= 108) rows.push([150, 366, y]);
    else rows.push([200 - main, 200 + main, y], [300 - right, 300 + right, y]);
  }
  return rows;
}

const n = (v: number) => String(Math.round(v * 10) / 10);
const rowsPath = (rows: [number, number, number][]) =>
  rows.map(([from, to, y]) => `M${n(from)} ${n(y)}H${n(to)}`).join('');
const COURSES = courses();
const BRICK_ROWS = rowsPath(COURSES);
/** Joints between bricks are the dashes of a thick line, so a wall is one short path. */
const JOINTS = [0, 1].map((odd) =>
  rowsPath(COURSES.filter((_, i) => i % 2 === odd).map(([a, b, y]) => [a + odd * 4, b, y + 2])),
);
const TILE_ROWS = rowsPath(
  Array.from({ length: 16 }, (_, i) => 112 + i * 4).map((y) => {
    const half = STEPS.find(([top]) => y >= top)?.[1] ?? 10.5;
    return [DOOR_X - half, DOOR_X + half, y];
  }),
);
const STEPPED =
  `M${DOOR_X} 86` +
  [...STEPS]
    .reverse()
    .map(
      ([top, half], i) =>
        (i === 0 ? `L${DOOR_X + 5} 95V${top}` : '') + `H${DOOR_X + half}V${top + 10}`,
    )
    .join('') +
  `V176H${DOOR_X - 31.5}` +
  STEPS.map(([top, half], i) => `V${top}H${DOOR_X - (STEPS[i + 1]?.[1] ?? 5)}`).join('') +
  `V95z`;
const SHINGLES = rowsPath(
  Array.from({ length: 7 }, (_, i) => 77 + i * 4).map((y) => [
    200 + ((y - 72) * 50) / 34,
    245 + ((y - 74) * 28) / 30,
    y,
  ]),
);

export type SkylineOptions = {
  phase: SkyPhase;
  /** Snow is falling at the masjid. */
  snow: boolean;
  /** Tonight's lit part of the moon, centred on 0,0 (see moonTerminator); null hides it. */
  moon: { path: string; color: string } | null;
  width: number;
  /** Room under the river for the tab bar that floats over it. */
  below: number;
};

export const MOON_RADIUS = 13;
const MOON_X = 345;
const MOON_Y = 26;

const scaleFor = (width: number) => Math.min(width, GROW_TO) / ART_WIDTH;

export const skylineHeight = (width: number, below: number) =>
  Math.round(RIVER_Y * scaleFor(width) + RIVER_SHOWN + below);

export function skylineSvg({ phase, snow, moon, width, below }: SkylineOptions): string {
  const look = LOOKS[phase];
  const c = COLORS[look];
  const lawn = snow ? c.snow : c.lawn;
  const lawnFar = snow ? c.snow : c.lawnFar;
  const scale = scaleFor(width);
  const height = skylineHeight(width, below);
  const w = width / scale;
  const h = height / scale;
  // Wide windows show more lawn and river on both sides; the building stays in the middle.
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
  /** Light lying on the water, narrower the nearer it comes. */
  const reflection = (at: number[], size: number, color: string, level: number) =>
    [0, 1, 2, 3, 4]
      .map((i) => {
        const line = size * (1 - i * 0.13);
        return stroke(
          at.map((x) => `M${n(x - line / 2)} ${207 + i * 6}h${n(line)}`).join(''),
          color,
          1.6,
          `opacity="${((0.6 - i * 0.1) * level).toFixed(2)}"`,
        );
      })
      .join('');
  const rect = (x: number, y: number, rw: number, rh: number) =>
    `M${n(x)} ${n(y)}h${n(rw)}v${n(rh)}h${n(-rw)}z`;
  const dots = (at: number[][], color: string, size: number) =>
    stroke(at.map(([x, y]) => `M${x} ${y}h.1`).join(''), color, size);
  const allWindows = [...WINDOWS, ...GABLE_WINDOWS];
  const roofEdge = 'M145 109L200 71L255 109M265 107L300 67L335 107M330 107H369M251 105.500H268';

  const masjid = [
    shape('M196 74H246L274 104H250z', snow ? c.snow : c.roof),
    snow
      ? ''
      : stroke(
          SHINGLES,
          c.line,
          0.5,
          'opacity="0.45" stroke-linecap="butt" stroke-dasharray="3.5 1"',
        ),
    shape('M300 70L262 104H338z', snow ? c.snow : c.roof),
    shape('M150 176V106L200 72L250 106V176z', c.brick),
    shape('M250 176V104H270V176z', c.brickShade),
    shape('M270 176V104L300 70L330 104V176z', c.brick),
    shape('M330 176V108H366V176z', c.brickShade),
    stroke(BRICK_ROWS, c.line, 0.35, 'opacity="0.28"'),
    ...JOINTS.map(
      (d) =>
        `<path d="${d}" fill="none" stroke="${c.line}" stroke-width="4" stroke-linecap="butt" stroke-dasharray="0.35 7.65" opacity="0.28"/>`,
    ),
    // Cream tile: strips under the windows, the corners of the gable, and a course at the foot.
    fill(
      WINDOWS.map(([x, y]) => rect(x, y + 13, 7, y > 130 ? 17 : 19)).join('') +
        rect(270.5, 106, 3.5, 70) +
        rect(326, 106, 3.5, 70) +
        rect(362.5, 109, 3, 67) +
        rect(150.5, 170, 215, 5.6),
      c.cream,
    ),
    stroke('M150 170H366', c.line, 0.5, 'opacity="0.5"'),
    // Pointed outlines in the brick over the gable's windows.
    stroke(
      [281, 312].map((x) => `M${x - 2} 170V107L${x + 3.5} 99L${x + 9} 107V170`).join(''),
      c.line,
      0.6,
      'opacity="0.55"',
    ),
    // The stepped cream front, tile by tile.
    shape(STEPPED, c.cream),
    stroke(TILE_ROWS, c.line, 0.35, 'opacity="0.35"'),
    `<path d="${TILE_ROWS}" transform="translate(0 2)" fill="none" stroke="${c.line}" stroke-width="4" stroke-linecap="butt" stroke-dasharray="0.35 3.15" opacity="0.35"/>`,
    // Windows: frame, sill, light and a curtain's edge.
    shape(allWindows.map(([x, y]) => rect(x, y, 7, 13)).join(''), c.window),
    stroke(allWindows.map(([x, y]) => `M${x + 3.5} ${y}v13`).join(''), c.line, 0.7),
    stroke(
      allWindows.map(([x, y]) => `M${x + 1.6} ${y + 1.8}v9.4`).join(''),
      c.trim,
      0.7,
      'opacity="0.6"',
    ),
    stroke(allWindows.map(([x, y]) => `M${x - 0.8} ${y + 13.9}h8.6`).join(''), c.brickShade, 1.5),
    // The glass block window over the door.
    shape(rect(195, 99, 10, 7), c.window),
    stroke('M195 101.300h10M195 103.600h10M197.5 99v7M200 99v7M202.5 99v7', c.trim, 0.4),
    shape(rect(296, 87, 8, 4.5), c.trim),
    // The porch: beam, pillar, sign, bench and the two wooden doors.
    shape(rect(183, 147, 34, 29), c.porch),
    fill('M183 147H217L201 158V176H183z', c.line, 'opacity="0.14"'),
    shape(rect(181, 143.5, 38, 3.5), c.trim),
    shape(rect(183, 147, 3.5, 29), c.trim),
    shape(rect(188, 151, 11, 5.5), c.sign),
    stroke('M189.5 152.900h8M190.3 154.700h6.4', c.iron, 0.6),
    stroke('M189 169.500h8.500M189 167.200h8.500M189.7 166v9M196.8 166v9', c.iron, 0.8),
    shape(rect(201.5, 152, 13, 24), c.door),
    stroke('M208 152V176M206.9 163.500v3.500M209.1 163.500v3.5', c.line, 0.6),
    stroke('M205.5 155.500v5M210.5 155.500v5', c.iron, 1),
    // Gutters, eaves and downpipes.
    stroke(roofEdge, c.line, 4.6),
    stroke(roofEdge, snow ? c.snow : c.trim, 3.2),
    stroke('M149 110.500L200 75.500L251 110.500M269 108.500L300 72.500L331 108.5', c.cream, 1.6),
    stroke('M268.5 106V174M332 108V174', c.line, 2.2),
    stroke('M268.5 106V174M332 108V174', c.trim, 1.3),
    // Lamps on the wall.
    stroke('M287 137h4M311 137h4M345.5 137h4M229.5 137h4', c.iron, 1.6),
    glow(208, 160, 34, 0.9),
    glow(284, 118, 18, 0.6),
    glow(315, 118, 18, 0.6),
    glow(348, 126, 22, 0.6),
    glow(160, 122, 18, 0.6),
    glow(240, 122, 18, 0.6),
  ];

  const balusters = Array.from({ length: 15 }, (_, i) => `M${73.5 + i * 4} 169V180`).join('');
  const pickets = Array.from({ length: 9 }, (_, i) => `M${30 + i * 4} 185V172`).join('');

  const parts = [
    moon ? fill(moon.path, moon.color, `transform="translate(${MOON_X} ${MOON_Y})"`) : '',

    // Far treeline and the bell tower.
    fill(
      `M${left} 176V148H-40Q-10 138 20 146T80 140T140 148T220 142T300 146T360 138T430 146H${right}V176z`,
      c.far,
      'opacity="0.75"',
    ),
    fill(
      'M30 150V84h3V66h2V58l8-14l8 14v8h2v18h3v66z M39 66v14h2.5v-14z M44.5 66v14h2.5v-14z',
      c.far,
      'fill-rule="evenodd"',
    ),
    fill(`M${left} 176H-40Q60 162 180 170T430 166H${right}V214H${left}z`, lawnFar),
    fill(`M${left} 186H-40Q80 176 210 182T430 178H${right}V216H${left}z`, lawn),

    `<g transform="translate(${MASJID.x} ${MASJID.y}) scale(${MASJID.scale})">${masjid.join('')}</g>`,

    // The path from the porch, evergreens along the wall.
    fill('M178 178H218Q216 184 226 190L160 190Q176 185 178 178z', snow ? c.snow : c.trim),
    pine(240, 180, 0.7),
    pine(262, 180, 0.95),
    pine(277, 181, 0.7),
    pine(334, 181, 0.7),
    pine(353, 181, 0.85),
    pine(380, 182, 1),

    // The picket fence, then the gazebo.
    stroke(pickets, c.line, 3),
    stroke('M28 176H62M28 182H62', c.line, 2),
    stroke(pickets, snow ? c.snow : c.wood, 1.9),
    stroke('M28 176H62M28 182H62', c.wood, 1),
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
    pine(152, 193, 1),

    // The notice board on its two black posts.
    stroke('M298 193V165M314 193V165', c.iron, 1.6),
    dots(
      [
        [298, 164],
        [314, 164],
      ],
      c.iron,
      3,
    ),
    shape(rect(300, 166, 12, 17), c.notice),
    stroke(
      'M302 169.500h8M302 172h8M302 174.500h6M302 177h8M302 179.500h5',
      c.iron,
      0.6,
      'opacity="0.6"',
    ),

    // Flower beds.
    snow
      ? ''
      : dots(
          [
            [66, 194.5],
            [72, 195.5],
            [96, 195],
            [128, 195.5],
            [140, 194.5],
            [306, 194],
            [320, 194],
          ],
          c.pine,
          5,
        ) +
        dots(
          [
            [70, 194],
            [75, 195],
            [98, 194.5],
            [130, 194.5],
            [309, 193.5],
          ],
          c.yellow,
          3,
        ) +
        dots(
          [
            [84, 195],
            [89, 196],
            [111, 195.5],
            [117, 194.5],
            [303, 194],
            [317, 193.5],
          ],
          c.pink,
          3.4,
        ),

    // The young tree: bare while it snows.
    stroke('M22 192V160M22 172L15 164M22 168L29 160', c.line, 1.5),
    snow
      ? stroke('M22 160L18 146M22 160L27 145M15 164L9 154M29 160L36 151', c.line, 0.9)
      : shape(
          'M22 132Q35 134 36 148Q42 160 28 166Q14 170 8 160Q4 146 12 141Q14 133 22 132z',
          c.tree,
        ),

    // The river, down behind the tab bar.
    fill(`M${left} 203H-40Q50 196 140 202T300 200T430 203H${right}V${h}H${left}z`, c.river),
    stroke(
      `M${left} 203H-40Q50 196 140 202T300 200T430 203H${right}`,
      c.line,
      0.9,
      'opacity="0.5"',
    ),
    c.lights
      ? reflection([102], 34, GLOW, c.lights) +
        reflection([204], 20, GLOW, c.lights) +
        reflection([287, 320], 9, GLOW, c.lights)
      : '',
    moon ? reflection([MOON_X], 30, moon.color, 1.3) : '',
    stroke(
      'M8 212h26M52 224h34M150 216h22M232 210h26M250 228h40M120 236h30M30 240h22M350 240h30',
      c.ripple,
      1.1,
      'opacity="0.45"',
    ),
  ];

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} 0 ${w} ${h}" stroke-linecap="round" stroke-linejoin="round">` +
    `<defs><radialGradient id="glow"><stop offset="0" stop-color="${GLOW}" stop-opacity="0.75"/><stop offset="1" stop-color="${GLOW}" stop-opacity="0"/></radialGradient></defs>` +
    `${parts.join('')}</svg>`
  );
}
