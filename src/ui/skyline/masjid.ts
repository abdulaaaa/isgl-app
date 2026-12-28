import { type Brush, every, n } from './brush';

type Row = [from: number, to: number, y: number];
const rowsPath = (rows: Row[]) =>
  rows.map(([from, to, y]) => `M${n(from)} ${n(y)}H${n(to)}`).join('');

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

/** The brick masjid itself: walls, gable, cream corner, porch, windows and gutters. */
export function drawMasjid(brush: Brush): string[] {
  const { look, snow, c, fill, shape, stroke, shade, glow, rect } = brush;
  const allWindows = [...WINDOWS, ...GABLE_WINDOWS];
  const eaves = 'M134 103H218M290 103H379';
  const gable = 'M214 105.5L254 69L294 105.5';
  return [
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
}
