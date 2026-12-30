import {
  ALWAYS,
  type CarLook,
  CHANCE,
  COMMUNITY,
  drawCars,
  FRONT_WAY,
  park,
  RESERVED,
  type Parked,
  SIDE_WAY,
  SPOTS,
  STREET_SIZE,
} from './cars';
import type { Crowd } from '../../domain/crowd';

const LOOK: CarLook = {
  tint: '#000000',
  amount: 0,
  glass: '#334455',
  dark: '#111111',
  rim: '#CCCCCC',
  line: '#000011',
  shade: '#000022',
  depth: 0.3,
  light: '#FFFFFF',
  snow: null,
};

const VANISH = { x: 231, y: 146 };
const everyone: Parked = {
  lot: COMMUNITY.slice(0, 3).map((car, i) => ({ car, x: 228 + i * 28, y: 196 })),
  street: COMMUNITY.slice(3).map((car, i) => ({ car, x: 2 + i * 60 })),
};
const draw = (o: Partial<CarLook> = {}) => drawCars(everyone, { ...LOOK, ...o }, VANISH);
const visits = Array.from({ length: 3000 }, (_, seed) => park(seed, 'full', 0, 390));
const all = ({ lot, street }: Parked) => [...lot, ...street].map((p) => p.car);
const known = new Set(COMMUNITY);

describe('who is parked', () => {
  it.each(Object.keys(CHANCE) as Crowd[])('has the right share of cars there: %s', (crowd) => {
    const seen = Array.from({ length: 3000 }, (_, seed) => all(park(seed, crowd, 0, 390)));
    for (const car of COMMUNITY) {
      const times = seen.map((cars) => cars.filter((c) => c === car).length);
      expect(Math.max(...times)).toBe(1);
      const share = times.filter(Boolean).length / seen.length;
      if (ALWAYS.includes(car)) expect(share).toBe(1);
      else expect(Math.abs(share - CHANCE[crowd].community)).toBeLessThan(0.03);
    }
  });

  it('always has the green RAV4 and the grey Sentra, and is busiest at Maghrib and Isha', () => {
    expect(ALWAYS.map((car) => car.color)).toEqual(['#62604A', '#A3A7AC']);
    const average = (crowd: Crowd) =>
      visits.reduce((sum, _, seed) => sum + all(park(seed, crowd, 0, 390)).length, 0) / 3000;
    const [full, some, day, few, night] = (['full', 'some', 'day', 'few', 'night'] as const).map(
      average,
    ) as [number, number, number, number, number];
    expect(full).toBeGreaterThan(some + 2);
    expect(some).toBeGreaterThan(day + 1);
    expect(day).toBeGreaterThan(few);
    expect(few).toBeGreaterThan(night);
    expect(night).toBeLessThan(2.6);
  });

  it('has two spots facing the masjid, two side-on behind each other and a slanted row beside it', () => {
    expect(SPOTS.map((s) => s.way ?? 'facing')).toEqual([
      'facing',
      'facing',
      'across',
      'across',
      'beside',
      'beside',
      'beside',
    ]);
    // The side-on pair is stacked: level with each other, one nearer the street.
    const [, , a, b] = SPOTS;
    expect(b!.x).toBe(a!.x);
    expect(b!.y - a!.y).toBeGreaterThan(7);
    // Even the longest car there stays clear of the way in.
    expect(b!.x - 50.5 * 0.79).toBeGreaterThan(FRONT_WAY.to);
    // The nearer one is drawn last, over the other.
    for (const { lot } of visits) {
      const ys = lot.filter((p) => p.way === 'across').map((p) => p.y);
      expect(ys).toEqual([...ys].sort((m, n) => m - n));
    }
  });

  it('slants the cars beside the masjid towards it, from its front corner to the back', () => {
    const row = SPOTS.filter((s) => s.way === 'beside');
    const boxes = row.map((spot) => {
      const lot = [{ ...spot, car: COMMUNITY[5]! }];
      const [svg] = drawCars({ lot, street: [] }, LOOK, VANISH);
      const at = [...svg!.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => [+m[1]!, +m[2]!] as const);
      return { left: Math.min(...at.map(([x]) => x)), foot: Math.max(...at.map(([, y]) => y)), at };
    });
    for (const { left, foot, at } of boxes) {
      expect(left).toBeGreaterThan(377); // clear of the building
      // The nearest point is the back bumper, right of the nose.
      expect(at.find(([, y]) => y === foot)![0]).toBeGreaterThan(left + 4);
    }
    const feet = boxes.map((b) => b.foot);
    expect(feet).toEqual([...feet].sort((a, b) => b - a));
    // The masjid's front wall stands on 178: the first car's nose is level with it.
    const nose = boxes[0]!.at.filter(([x]) => x < boxes[0]!.left + 1).map(([, y]) => y);
    expect(Math.abs(Math.max(...nose) - 180)).toBeLessThan(4);
    expect(feet.at(-1)).toBeLessThan(177);
  });

  it('keeps cars in their places while others come and go', () => {
    for (let seed = 0; seed < 200; seed++) {
      const busy = park(seed, 'full', 0, 390);
      const late = park(seed, 'night', 0, 390);
      for (const p of late.lot) expect(busy.lot).toContainEqual(p);
      for (const p of late.street) expect(busy.street).toContainEqual(p);
    }
  });

  it('always has the green RAV4, and nobody else, in the first spot beside the masjid', () => {
    expect(RESERVED.car.color).toBe('#62604A');
    expect(RESERVED.spot).toBe(SPOTS.find((s) => s.way === 'beside'));
    for (const crowd of Object.keys(CHANCE) as Crowd[]) {
      for (let seed = 0; seed < 500; seed++) {
        const { lot, street } = park(seed, crowd, -655, 1045);
        const there = lot.filter((p) => p.way === 'beside' && p.back === RESERVED.spot.back);
        expect(there).toEqual([{ ...RESERVED.spot, car: RESERVED.car }]);
        expect(all({ lot, street }).filter((car) => car === RESERVED.car)).toHaveLength(1);
      }
    }
  });

  it('parks everyone else somewhere else each time', () => {
    for (const car of COMMUNITY.filter((c) => c !== RESERVED.car)) {
      const lots = visits.filter((v) => v.lot.some((p) => p.car === car)).length;
      expect(lots).toBeGreaterThan(300);
      expect(lots).toBeLessThan(2400);
    }
  });

  it.each([
    ['a phone', 0, 390],
    ['a wide window', -655, 1045],
  ])('never overlaps two cars or runs off the curb on %s', (_, left, right) => {
    for (let seed = 0; seed < 1000; seed++) {
      const { lot, street } = park(seed, 'full', left, right);
      const spots = lot.map((p) =>
        SPOTS.findIndex((s) => s.x === p.x && s.back === p.back && p.y >= s.y && p.y <= s.y + 1),
      );
      expect(spots).not.toContain(-1);
      expect(new Set(spots).size).toBe(lot.length);
      const row = [...street].sort((a, b) => a.x - b.x);
      let free = Math.max(left, -84);
      for (const { car, x } of row) {
        expect(x).toBeGreaterThanOrEqual(free);
        const end = x + car.length * STREET_SIZE;
        free = end + 4.5;
        // The ways in, and the yellow curbs beside them, stay open.
        for (const { from, to } of [FRONT_WAY, SIDE_WAY]) {
          expect(end < from - 14 || x > to + 14).toBe(true);
        }
        // The community's cars stay where a phone can see them.
        if (known.has(car)) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(free).toBeLessThan(394);
        }
      }
      expect(free - 4.5).toBeLessThanOrEqual(right);
    }
  });
});

describe('drawing the cars', () => {
  it('gives every car its own paint', () => {
    const drawn = draw();
    [...everyone.lot, ...everyone.street].forEach(({ car }, i) => {
      expect(drawn[i]).toContain(car.color.toLowerCase());
      expect(drawn[i]).not.toMatch(/NaN|undefined/);
    });
  });

  it('points the cars in the lot at the masjid, clear of its wall', () => {
    for (const v of visits.slice(0, 200)) {
      const lot = v.lot.filter((p) => !p.way);
      drawCars({ lot, street: [] }, LOOK, VANISH).forEach((svg, i) => {
        const ys = [...svg.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
        expect(Math.max(...ys)).toBeCloseTo(lot[i]!.y, 1); // the back bumper is nearest
        expect(Math.min(...ys)).toBeGreaterThan(174);
      });
    }
  });

  it('stands the cars facing the masjid straight and level', () => {
    const lot = SPOTS.filter((s) => !s.way).map((s) => ({ ...s, car: COMMUNITY[4]! }));
    expect(new Set(lot.map((p) => p.y)).size).toBe(1);
    drawCars({ lot, street: [] }, LOOK, VANISH).forEach((svg, i) => {
      const xs = [...svg.matchAll(/[ML]([\d.]+) [\d.]+/g)].map((m) => Number(m[1]));
      // Its nose doesn't reach out past its own back on either side, but for the shadow.
      expect(Math.min(...xs)).toBeGreaterThan(lot[i]!.x - 8.5);
      expect(Math.max(...xs)).toBeLessThan(lot[i]!.x + 10.5);
    });
  });

  it('darkens the paint at night and puts snow on the roofs', () => {
    const night = draw({ tint: '#000040', amount: 0.5 }).join('');
    expect(night).toContain('#4e1238'); // the red X5, halfway to the tint
    const snowy = draw({ snow: '#FAFBFC' });
    expect(snowy.every((svg) => svg.includes('#FAFBFC'))).toBe(true);
    expect(draw().join('')).not.toContain('#FAFBFC');
  });
});
