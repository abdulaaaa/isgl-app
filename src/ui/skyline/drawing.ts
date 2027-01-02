import type { Crowd } from '../../domain/crowd';
import type { SkyPhase } from '../theme';
import { makeBrush, n, n2 } from './brush';
import { drawFarCampus, drawHonors, drawNeighbours, hallTop, VANISH } from './campus';
import { drawCars, FRONT_WAY, park, SIDE_WAY, SLANTED_LINES, YELLOW } from './cars';
import { BLACK_ROAD, GLOW, LOOKS } from './colors';
import { drawMasjid } from './masjid';

/**
 * ISGL's own building and the campus around it as a few still SVGs, seen from across 1st Street
 * and laid out from a street photo (April 2026): the brick masjid facing you, its green-domed
 * gazebo on the corner, and Honors College running away along Russell Street. Pure text, so the
 * phone apps (Skia) and the web (an image) draw exactly the same picture. Only the colours change.
 * It comes in layers so that the far campus can move against the masjid and the trees can sway;
 * nothing is redrawn for that.
 *
 * This file puts the layers together and draws the ground, the gazebo and the street. The masjid
 * is in masjid.ts, everything around it in campus.ts, the cars in cars.ts, the colours of each
 * light in colors.ts, and the shapes they are all made of in brush.ts.
 *
 * Directions are from OpenStreetMap, looking north from 1st Street: Honors College South along
 * Russell Street with Windsor Halls behind it, Mackey Arena almost straight behind the masjid, and
 * the University Street garage, the Bell Tower and the Math building to the east. From the real
 * sidewalk the masjid and Honors hide Mackey and Windsor, so both are drawn raised and nudged
 * sideways to where there is room for them. The parking on the east side is turned towards us, since
 * the building would hide it from here.
 *
 * Depth comes from one light, high on the left in front of the building: whatever stands forward
 * (the gable, the cream corner, the eaves, the gazebo) shades what is behind it and to its right.
 */

/** The drawing is laid out for a phone this wide, and grows until GROW_TO on wider screens. */
const ART_WIDTH = 440;
const GROW_TO = 560;
/** Where the lawn meets the sidewalk, and how much street shows above the tab bar. */
const STREET_Y = 203;
const STREET_SHOWN = 28;

/** The pines along the wall: where, and how big. */
const PINES = [
  [277, 0.8],
  [298, 0.6],
  [312, 0.8],
  [333, 0.6],
  [349, 0.8],
  [361, 0.6],
] as const;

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
  /** For the Purdue colours, where the night's navy street would clash. */
  blackRoad?: boolean;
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
  blackRoad = false,
}: SkylineOptions): SkylineLayer[] {
  const look = LOOKS[phase];
  const made = makeBrush(look, snow);
  const brush = blackRoad ? { ...made, c: { ...made.c, ...BLACK_ROAD } } : made;
  const {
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
    farTree,
    crown,
  } = brush;
  const lawn = snow ? c.snow : c.lawn;
  const lawnFar = snow ? c.snow : c.lawnFar;
  const scale = scaleFor(width);
  const height = skylineHeight(width, below);
  const w = width / scale;
  const h = height / scale;
  // Wide windows show more lawn and street on both sides; the building stays in the middle.
  const left = Math.min(ART_WIDTH / 2 - w / 2, 0);
  const right = left + w;
  // West of the hall and east of the masjid, only on windows wide enough to show them.
  const wideTrees = left > -215 ? [] : [farTree(-238, 186, 34), farTree(-322, 184, 26)];

  if (right >= 450) wideTrees.push(farTree(546, 186, 40), farTree(650, 184, 30));

  const concrete = snow ? c.snow : c.sidewalk;
  // Cars keep the ways in clear of snow.
  const apron = snow ? c.road : c.sidewalk;
  const ways = [FRONT_WAY, SIDE_WAY].map(({ from, to }) => [from, to] as const);
  const yellowCurb = ways
    .map(
      ([a, b]) =>
        `M${a - YELLOW} 209.8H${a - 4}L${a} 213.2H${a - YELLOW}zM${b + YELLOW} 209.8H${b + 4}L${b} 213.2H${b + YELLOW}z`,
    )
    .join('');
  const lanterns = [60, 88, 115, 144];
  const atCorner = left < -90;
  const stop = atCorner ? -80 : 9;
  const signs = [
    { x: 199, top: 179, foot: 208.5, size: 1 },
    { x: 358, top: 179, foot: 208.5, size: 1 },
    { x: 447, top: 179, foot: 208.5, size: 1 },
    { x: stop, top: 180, foot: 208.5, size: 1 },
    // Partway up Russell Street, where things look smaller.
    atCorner
      ? { x: -14, top: 170, foot: 190.5, size: 0.75 }
      : { x: 22, top: 165.5, foot: 183.5, size: 0.65 },
  ];
  const balusters = Array.from({ length: 15 }, (_, i) => `M${73.5 + i * 4} 169V180`).join('');

  const parts = [
    moon ? fill(moon.path, moon.color, `transform="translate(${MOON_X} ${MOON_Y})"`) : '',

    fill(`M${left} 170H${right}V203H${left}z`, lawnFar),
    ...drawHonors(brush, left),
    ...drawNeighbours(brush, right),
    // Russell Street, running north between the hall and the corner lawn.
    fill(`M${left} 180L-150 178L140 154V203H${left}z`, lawnFar),
    fill('M-210 203L95 166H118L-90 203z', c.road),
    fill(`M-90 203L70 174.500Q100 168 140 170H${right}V203z`, lawn),

    ...drawMasjid(brush),

    // The front lot, from the doors to its way in, with an island of grass at its far end. Back
    // along the building's east side is slanted parking, then the alley.
    fill(
      'M138 178.500H217.500V181H346L353 199.5H310Q300 199.7 294 203H212Q192 190 138 184z' +
        'M378 170.500H397.500L411 203H395Q397 200 393 197L378 185z',
      concrete,
    ),
    fill('M397.500 170H407L430 203H411z', c.road),
    stroke(
      'M346 181.500L353 199.5H310Q300 199.7 294 203M378 180V185L393 197Q397 200 395 203M397.500 170.5L411 203',
      c.line,
      0.6,
      'opacity="0.45"',
    ),
    // The building's own shadow at its foot.
    shade(
      'M186 178.500H217.500V181H290.500V178.500H377L380 183H298L294 185.500H222L219 182H188z',
      0.55,
    ),
    snow
      ? ''
      : stroke(
          'M208.500 183L207.5 196M234.500 183V196M260.500 183L261.5 196' +
            'M299 183L300 198.500H348L347 183M299.500 189.500H347.4' +
            SLANTED_LINES,
          c.lane,
          1,
        ),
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

    // The big tree by the masjid's corner. Bare while it snows.
    shade('M368 191.500H377L390 193.500Q380 195 366 193z', 0.9),
    `<g transform="translate(74.4 38.500) scale(0.8)">`,
    fill(
      'M367.500 192.500Q370.4 182 370 148H374Q373.8 182 377.300 192.500Q372 191 367.500 192.500z',
      c.bark,
    ),
    stroke(
      'M372 158Q373 120 371 88M372 154Q386 132 394 112' +
        'M372 130Q362 112 358 90M372 122Q382 104 386 84' +
        (snow
          ? 'M372 156Q362 134 350 122'
          : 'M371 88L372 66M358 90L355 82M386 84L395 80M394 112L405 108'),
      c.bark,
      2.4,
    ),
    snow
      ? stroke(
          'M371 90Q371 72 373 54M371 84Q364 70 361 60M372 78Q380 68 383 58M350 122Q340 115 327 116' +
            'M357 129Q344 128 331 135M352 124Q344 108 337 100M358 92Q352 78 347 70M359 100Q348 94 341 86' +
            'M386 86Q392 72 398 66M385 92Q396 86 405 84M394 113Q402 104 415 102M390 120Q404 117 417 122' +
            'M392 116Q399 98 407 93M370 149Q358 141 343 145M379 143Q394 135 405 141',
          c.bark,
          1,
        )
      : '',
    // Twigs, or leaves.
    snow
      ? stroke(
          'M371 70L367 58M372 66L377 54M366 74L357 68M377 71L389 62M353 80L343 76M354 82L353 68' +
            'M349 95L336 94M345 90L346 79M341 105L330 104M345 111L342 96M339 116L329 109M336 116L324 122' +
            'M343 129L333 126M341 130L336 141M391.5 75L390 63M392.5 73L404 72M396 86L403 77M397 86L408 91' +
            'M400 105L404 94L416 89M404 104L414 110M403 118L413 114M405 118L411 129M399 99L397 87' +
            'M357 142L349 136M354 142L347 151M391 137L398 129M393 137L401 147M363 113L351 109M382 101L379 90' +
            'M371 104L364 95M365 118L364 104M385.5 131L383 119',
          c.bark,
          0.5,
        )
      : crown(
          [
            [372, 71, 24, 13],
            [353, 86, 14, 8],
            [400, 90, 17, 10],
            [374, 96, 13, 7],
            [407, 114, 14, 8],
          ],
          c.tree,
        ),
    '</g>',
  ];

  const treesBehind = [
    ...wideTrees,
    // The blossom tree: many stems from one foot, and wider than the gazebo's dome is tall.
    `<g transform="translate(5.1 28) scale(0.85)">`,
    stroke(
      'M32.500 187Q28 170 10 152M33 187Q31 168 20 144M34 187Q33 165 32 138M35 187Q38 166 46 142M35.500 187Q43 168 57 149' +
        (snow
          ? 'M10 152L-1 138M20 144L14 124M20 144L25 122M32 138L34 112M46 142L46 118M46 142L57 126M57 149L67 136'
          : 'M20 144L11 130M32 138L33 116M46 142L54 131M10 152L6 150'),
      c.bark,
      1.8,
    ),
    snow
      ? ''
      : crown(
          [
            [33, 121, 22, 11],
            [9, 137, 16, 9],
            [57, 137, 16, 9],
            [33, 146, 13, 7],
            [6, 152, 9, 5],
          ],
          c.blossom,
        ),
    '</g>',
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
    ...lanterns.map((x) => glow(x, 148, 11)),
    dots(
      lanterns.map((x) => [x, 148]),
      c.line,
      7.5,
    ),
    dots(
      lanterns.map((x) => [x, 148]),
      c.lamp,
      5.7,
    ),
    stroke(
      lanterns.map((x) => `M${x - 1.2} 145.200v5.600M${x + 1.2} 145.200v5.6`).join(''),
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

    // The shadows of the young tree and the blossom tree.
    shade(
      'M65 196.500H68L80 194Q92 190.500 98 193T80 196.300zM31 188H38L48 186H36z',
      snow ? 0.4 : 0.9,
    ),
    // 1st Street: sidewalk, a strip of grass, curb and road, down behind the tab bar. Russell
    // Street joins it.
    fill(`M${left} 202H-210V210H${left}z M-90 202H${right}V210H-90z`, concrete),
    fill(`M${left} 207.300H-216V210H${left}z M-84 207.300H${right}V210H-84z`, lawn),
    fill(`M${left} 210H${right}V${h}H${left}z M-210 202H-90V211H-210z`, c.road),
    stroke(
      `M${left} 202H-210V210H${left}M${right} 202H-90V210H${right}`,
      c.line,
      0.8,
      'opacity="0.7"',
    ),
    `<path d="M${left} 204.700H-210M-90 204.700H${right}" fill="none" stroke="${c.line}" stroke-width="4.6" stroke-linecap="butt" stroke-dasharray="0.6 17.4" opacity="0.3"/>`,
    left < -90
      ? `<path d="M-204 205H-94" stroke="${c.sign}" stroke-width="8" stroke-linecap="butt" stroke-dasharray="6 6" opacity="0.8"/>`
      : '',
    // The curb's face.
    shade(`M${left} 210.400H-210V213H${left}zM-90 210.400H${right}V213H-90z`, 0.9),
    snow
      ? stroke(
          `M-88 212H${FRONT_WAY.from - YELLOW}M${FRONT_WAY.to + YELLOW} 212H${SIDE_WAY.from - YELLOW}M${SIDE_WAY.to + YELLOW} 212H${Math.max(right, SIDE_WAY.to + YELLOW)}`,
          c.snow,
          3,
        )
      : '',
    // The ways in: the curb drops, and concrete fans out over the sidewalk to the street.
    fill(ways.map(([a, b]) => `M${a + 7} 201.6H${b - 7}L${b} 213.4H${a}z`).join(''), apron),
    shade(ways.map(([a, b]) => `M${a + 2} 210.6H${b - 2}L${b} 213.4H${a}z`).join(''), 0.35),
    stroke(
      ways
        .map(
          ([a, b]) =>
            `M${a + 7} 202L${a} 213M${b - 7} 202L${b} 213M${(a + b) / 2} 202V213M${a + 4.5} 206H${b - 4.5}`,
        )
        .join(''),
      c.line,
      0.6,
      'opacity="0.4"',
    ),
    // Yellow curb on both sides of each, bending down to the street.
    fill(yellowCurb, c.lane, `stroke="${c.line}" stroke-width="0.6"`),

    // Green parking signs by and between the ways in, along Russell Street and under the stop sign on its
    // corner. The corner itself is out of a phone's sight, so there the stop sign stands at the
    // picture's edge.
    stroke(
      signs.map(({ x, top, foot }) => `M${x} ${foot}V${top}`).join('') + `M${stop} 182V172`,
      c.iron,
      1.3,
    ),
    shape(
      signs.map(({ x, top, size: k }) => rect(x - 2.8 * k, top, 5.6 * k, 8.5 * k)).join(''),
      c.parking,
    ),
    shape(
      signs
        .map(({ x, top, size: k }) => rect(x - 2.2 * k, top + 9.4 * k, 4.4 * k, 3.4 * k))
        .join(''),
      c.sign,
    ),
    shape(`M${stop - 2.7} 165.500h5.4l3.8 3.800v5.4l-3.8 3.800h-5.4l-3.8 -3.800v-5.4z`, c.stop),
    stroke(
      signs
        .map(
          ({ x, top, size: k }) =>
            `M${n(x - 0.9 * k)} ${n(top + 6.6 * k)}v${n(-4.6 * k)}h${n(1.8 * k)}v${n(2.4 * k)}h${n(-1.8 * k)}`,
        )
        .join('') +
        // STOP
        `M${stop - 2.6} 170.500h-1.8v1.500h1.8v1.500h-1.8M${stop - 2} 170.500h1.8m-0.900 0v3` +
        `M${stop + 0.4} 170.500h1.6v3h-1.6zM${stop + 2.8} 173.500v-3h1.7v1.700h-1.7`,
      c.sign,
      0.75,
    ),

    stroke(`M${left} 221.500H${right}M${left} 224.500H${right}`, c.lane, 1.2),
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

  // The young tree in front of the gazebo: bare while it snows.
  const treesFront = [
    stroke(
      'M66 195V138M66 172L59 156M66 168L74 155M66 156L61 144M66 152L71 144' +
        (snow ? 'M59 156L55 150M74 155L78 149M66 138L64 131M66 142L69 133' : ''),
      c.bark,
      1.2,
    ),
    snow
      ? ''
      : crown(
          [
            [66, 142, 10, 6],
            [58, 153, 8, 4.5],
            [74, 154, 8, 4.5],
          ],
          c.tree,
        ),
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
  // Every layer is an image in memory, so each is only as tall as what it shows.
  return [
    layer('far', drawFarCampus(brush, left, right), 46, 182),
    layer('masjid', parts, moon ? 0 : Math.min(60, hallTop(left) - 4), 206),
    layer('treesBehind', treesBehind, 110, 190, 183),
    layer('front', front, 84, h),
    layer('treesFront', treesFront, 129, 197, 192),
  ];
}
