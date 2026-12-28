import type { Crowd } from '../../domain/crowd';
import type { SkyPhase } from '../theme';
import { makeBrush, n, n2 } from './brush';
import { drawFarCampus, drawHonors, drawNeighbours, VANISH } from './campus';
import { drawCars, DRIVEWAY, park } from './cars';
import { GLOW, LOOKS } from './colors';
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

/** The pines along the wall: where, and how big. */
const PINES = [
  [277, 0.8],
  [298, 0.6],
  [312, 0.8],
  [333, 0.6],
  [349, 0.8],
  [366, 0.6],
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
  const brush = makeBrush(look, snow);
  const {
    c,
    ink,
    fill,
    shape,
    stroke,
    shade,
    light,
    glow,
    lamp,
    pine,
    pineShade,
    rect,
    dots,
    farTree,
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

  if (right >= 396) wideTrees.push(farTree(476, 186, 44), farTree(650, 184, 30));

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
    layer('far', drawFarCampus(brush, left, right), 46, 182),
    layer('masjid', parts, 0, h),
    layer('treesBehind', treesBehind, 108, 188, 183),
    layer('front', front, 84, h),
    layer('treesFront', treesFront, 126, 196, 192),
  ];
}
