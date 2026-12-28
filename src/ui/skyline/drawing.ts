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
const WINDOWS = [
  [156, 114],
  [237, 114],
  [156, 146],
  [237, 146],
  [281, 112],
  [311, 112],
  [281, 146],
  [311, 146],
  [338, 118],
  [352, 118],
  [338, 146],
  [352, 146],
] as const;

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

  const ink = `stroke="${c.line}" stroke-width="0.9" stroke-linejoin="round" stroke-linecap="round"`;
  const fill = (d: string, color: string, extra = '') =>
    `<path d="${d}" fill="${color}" ${extra}/>`;
  const shape = (d: string, color: string) => fill(d, color, ink);
  const stroke = (d: string, color: string, size: number, extra = '') =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${size}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  const glow = (x: number, y: number, r: number, level = 1) =>
    c.lights
      ? `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#glow)" opacity="${c.lights * level}"/>`
      : '';
  const lamp = (x: number, y: number, r: number) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.lamp}" ${ink}/>`;
  const pane = (x: number, y: number, pw = 7, ph = 13) =>
    shape(`M${x} ${y}h${pw}v${ph}h${-pw}z M${x + pw / 2} ${y}v${ph}`, c.window);
  const pine = (x: number, y: number, s: number) =>
    shape(
      `M${x - 6 * s} ${y}Q${x - 4 * s} ${y - 16 * s} ${x} ${y - 24 * s}Q${x + 4 * s} ${y - 16 * s} ${x + 6 * s} ${y}z`,
      c.pine,
    );
  /** Light lying on the water, narrower the nearer it comes. */
  const reflection = (x: number, size: number, color: string, level: number) =>
    [0, 1, 2, 3, 4]
      .map((i) => {
        const line = size * (1 - i * 0.13);
        return stroke(
          `M${x - line / 2} ${207 + i * 6}h${line}`,
          color,
          1.6,
          `opacity="${((0.6 - i * 0.1) * level).toFixed(2)}"`,
        );
      })
      .join('');
  const bars = (from: number, to: number) => {
    let d = '';
    for (let x = from; x < to; x += 3) d += `M${x} 168V180`;
    return d;
  };
  let bricks = '';
  for (let y = 118; y < 176; y += 6) bricks += `M150 ${y}H366`;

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

    // The masjid.
    shape('M196 74H246L274 104H250z', snow ? c.snow : c.roof),
    shape('M300 70L262 104H338z', snow ? c.snow : c.roof),
    shape('M150 176V106L200 72L250 106V176z', c.brick),
    shape('M250 176V104H270V176z', c.brickShade),
    shape('M270 176V104L300 70L330 104V176z', c.brick),
    shape('M330 176V108H366V176z', c.brickShade),
    stroke(bricks, c.line, 0.4, 'opacity="0.22"'),
    // Cream brick stepping up round the door.
    shape(
      'M168 176V140H175V130H182V120H189V110H194V96L200 86L206 96V110H211V120H218V130H225V140H232V176z',
      c.cream,
    ),
    stroke(
      'M145 109L200 71L255 109M265 107L300 67L335 107M330 107H369',
      snow ? c.snow : c.trim,
      3.2,
    ),
    pane(196, 102, 8, 8),
    ...WINDOWS.map(([x, y]) => pane(x, y)),
    shape('M296 90h8v5h-8z', c.trim),
    shape('M190 176V147Q190 140 200 136Q210 140 210 147V176z', c.door),
    shape('M200 137V176', 'none'),
    glow(200, 160, 34, 0.9),
    glow(284, 120, 20, 0.6),
    glow(314, 120, 20, 0.6),
    glow(345, 126, 22, 0.6),
    glow(160, 122, 18, 0.6),
    pine(262, 178, 0.9),
    pine(275, 179, 0.7),
    pine(326, 179, 0.7),
    pine(374, 180, 1.1),

    // The gazebo.
    glow(102, 160, 58),
    shape('M62 190V184H142V190z', c.wood),
    ...[67, 85, 116, 134].map((x) => shape(`M${x} 184V136h3V184z`, c.wood)),
    stroke(
      `M70 168H85M119 168H134M70 180H85M119 180H134${bars(73, 85)}${bars(122, 134)}`,
      c.line,
      0.8,
    ),
    shape('M57 138L62 124H142L147 138z', c.wood),
    shape('M64 124Q66 96 96 92H108Q138 96 140 124z', c.dome),
    snow
      ? fill(
          'M66 116Q72 95 96 91.5H108Q132 95 138 116Q126 108 116 112T96 108T78 111T66 116z',
          c.snow,
        )
      : fill('M74 120Q77 101 97 96Q84 104 82 120z', c.domeLight, 'opacity="0.8"'),
    shape('M94 92V89.5H110V92z', c.roof),
    stroke('M102 89V74', c.line, 1.4),
    `<circle cx="102" cy="83" r="2.2" fill="${c.trim}" ${ink}/>`,
    fill(
      'M104.5 62.5A6 6 0 1 0 104.5 73.5A4.7 4.7 0 1 1 104.5 62.5z',
      c.crescent,
      'transform="rotate(-35 102 68)"',
    ),
    stroke('M62 139Q76 149 87 139Q102 150 117 139Q128 149 142 139', c.line, 0.7),
    ...[69, 81, 95, 109, 124, 136].map((x) => lamp(x, 143, 1.3)),
    ...[61, 87, 117, 143].map((x) => glow(x, 147, 11) + lamp(x, 147, 3.1)),
    pine(52, 192, 0.9),
    pine(152, 192, 0.9),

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
      ? reflection(102, 34, GLOW, c.lights) +
        reflection(200, 18, GLOW, c.lights) +
        reflection(284, 9, GLOW, c.lights) +
        reflection(314, 9, GLOW, c.lights)
      : '',
    moon ? reflection(MOON_X, 30, moon.color, 1.3) : '',
    stroke(
      'M8 212h26M52 224h34M150 216h22M232 210h26M250 228h40M120 236h30M30 240h22M350 240h30',
      c.ripple,
      1.1,
      'opacity="0.45"',
    ),
  ];

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} 0 ${w} ${h}">` +
    `<defs><radialGradient id="glow"><stop offset="0" stop-color="${GLOW}" stop-opacity="0.75"/><stop offset="1" stop-color="${GLOW}" stop-opacity="0"/></radialGradient></defs>` +
    `${parts.join('')}</svg>`
  );
}
