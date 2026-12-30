import { type Brush, every, n, n2 } from './brush';
import { GLOW } from './colors';

// Everything that runs north, like Russell Street, heads for one point on the horizon.
export const VANISH = { x: 231, y: 146 };
/** The height at x of a line to that point; `slope` is how steeply it gets there. */
const away = (x: number, slope: number) => VANISH.y - slope * (VANISH.x - x);
const HALL = { from: -150, to: 140, eaves: 0.25, ridge: 0.325, foot: -0.084 };
/** The hall's nearer end faces 1st Street. */
const HALL_END = -212;

/** The top of the hall in a picture that starts at `left`: its roof climbs to a peak in the west. */
export const hallTop = (left: number) => Math.max(12, Math.floor(away(left, HALL.ridge)));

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

/** Honors College South, running away along Russell Street. */
export function drawHonors(brush: Brush, left: number): string[] {
  const { look, c, fill, stroke, shade, rect, windowRow, roofOf } = brush;
  const wall = (from: number, to: number, top: number, low: number) =>
    `M${from} ${n(away(from, top))}L${to} ${n(away(to, top))}V${n(away(to, low))}L${from} ${n(away(from, low))}z`;
  const windows = hallWindows(left);
  const recess = `stroke="${c.shade}" stroke-width="0.7" stroke-opacity="${n2(c.depth)}"`;
  // Honors College South across Russell Street: five floors of brick under slate, with stone gables.
  return [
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
}

/** The small neighbours east of the masjid, on windows wide enough to show them. */
export function drawNeighbours(brush: Brush, right: number): string[] {
  const { c, fill, stroke, shade, rect, windowRow, roofOf } = brush;
  if (right < 450) return [];
  return [
    fill('M500 170V128H612V170z', c.house),
    fill('M490 128L516 110H596L622 128z', roofOf(c.houseRoof)),
    // From here their west sides show too, and those catch the light.
    shade(`M512 128H612V170H512z${rect(500, 128, 112, 3)}`, 0.45),
    shade('M516 110H596L622 128H512z', 0.4),
    windowRow(522, 606, 144, 9, 14),
    fill('M446 174V150H518V174z', c.house),
    fill('M442 150L452 140H512L522 150z', roofOf(c.houseRoof)),
    shade(`M454 150H518V174H454z${rect(446, 150, 72, 2.5)}`, 0.45),
    shade('M452 140H512L522 150H454z', 0.4),
    stroke('M460 160H510M460 166H510', c.pane, 0.8),
  ];
}

/** What stands behind: treeline, Windsor, Mackey, and on wide windows the garage, Bell Tower and Math building. */
export function drawFarCampus(brush: Brush, left: number, right: number): string[] {
  const { look, snow, c, fill, stroke, shade, light, rect, dots, windowRow, roofOf } = brush;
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

  const wideEast = right >= 450;
  return [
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
}
