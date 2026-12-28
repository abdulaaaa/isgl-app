import { type CarLook, COMMUNITY, drawCars, park, type Parked, STREET_SIZE } from './cars';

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
const visits = Array.from({ length: 3000 }, (_, seed) => park(seed, 0, 390));
const all = ({ lot, street }: Parked) => [...lot, ...street].map((p) => p.car);
const known = new Set(COMMUNITY);

describe('who is parked', () => {
  it("has each of the community's cars there nine times out of ten, never twice", () => {
    for (const car of COMMUNITY) {
      const times = visits.map((v) => all(v).filter((c) => c === car).length);
      expect(Math.max(...times)).toBe(1);
      const share = times.filter(Boolean).length / visits.length;
      expect(share).toBeGreaterThan(0.88);
      expect(share).toBeLessThan(0.92);
    }
  });

  it('adds passers-by on some visits, and puts everyone somewhere else each time', () => {
    const extras = visits.map((v) => all(v).filter((c) => !known.has(c)).length);
    expect(Math.min(...extras)).toBe(0);
    expect(Math.max(...extras)).toBe(3);
    for (const car of COMMUNITY) {
      const lots = visits.filter((v) => v.lot.some((p) => p.car === car)).length;
      expect(lots).toBeGreaterThan(300);
      expect(lots).toBeLessThan(2400);
    }
    expect(park(7, 0, 390)).toEqual(park(7, 0, 390));
  });

  it.each([
    ['a phone', 0, 390],
    ['a wide window', -655, 1045],
  ])('never overlaps two cars or runs off the curb on %s', (_, left, right) => {
    for (let seed = 0; seed < 1000; seed++) {
      const { lot, street } = park(seed, left, right);
      expect(new Set(lot.map((p) => p.x)).size).toBe(lot.length);
      const row = [...street].sort((a, b) => a.x - b.x);
      let free = Math.max(left, -84);
      for (const { car, x } of row) {
        expect(x).toBeGreaterThanOrEqual(free);
        free = x + car.length * STREET_SIZE + 4.5;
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
      drawCars({ ...v, street: [] }, LOOK, VANISH).forEach((svg, i) => {
        const ys = [...svg.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
        expect(Math.max(...ys)).toBeCloseTo(v.lot[i]!.y, 1); // the back bumper is nearest
        expect(Math.min(...ys)).toBeGreaterThan(174);
      });
    }
  });

  it('darkens the paint at night and puts snow on the roofs', () => {
    const night = draw({ tint: '#000040', amount: 0.5 }).join('');
    expect(night).toContain('#4e1238'); // the red X5, halfway to the tint
    const snowy = draw({ snow: '#FAFBFC' });
    expect(snowy.every((svg) => svg.includes('#FAFBFC'))).toBe(true);
    expect(draw().join('')).not.toContain('#FAFBFC');
  });
});
