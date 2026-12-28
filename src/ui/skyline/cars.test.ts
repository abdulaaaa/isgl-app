import { type CarLook, IN_LOT, ON_STREET, parkedCars, STREET_SIZE } from './cars';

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
const draw = (o: Partial<CarLook> = {}) => parkedCars({ ...LOOK, ...o }, VANISH);
const PARKED = [...IN_LOT, ...ON_STREET];

describe('parked cars', () => {
  it('draws every car in its own paint', () => {
    const drawn = draw();
    expect(PARKED.map((p) => p.car.model).sort()).toEqual([
      '2004 Toyota Camry',
      '2010 BMW X5',
      '2012 Nissan Sentra',
      '2013 Acura ILX',
      '2013 Toyota RAV4',
      '2016 Subaru Outback',
      '2020 BMW 330i',
    ]);
    PARKED.forEach(({ car }, i) => {
      expect(drawn[i]).toContain(car.color.toLowerCase());
      expect(drawn[i]).not.toMatch(/NaN|undefined/);
    });
  });

  it('scatters them along the curb without touching, all within a phone', () => {
    const gaps = ON_STREET.slice(1).map(({ x }, i) => {
      const before = ON_STREET[i]!;
      return x - before.x - before.car.length * STREET_SIZE;
    });
    expect(Math.min(...gaps)).toBeGreaterThan(5);
    expect(new Set(gaps.map(Math.round)).size).toBe(gaps.length);
    const last = ON_STREET.at(-1)!;
    expect(last.x + last.car.length * STREET_SIZE).toBeLessThan(390);
  });

  it('points the cars in the lot at the masjid, clear of its wall', () => {
    draw()
      .slice(0, IN_LOT.length)
      .forEach((svg, i) => {
        const ys = [...svg.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
        expect(Math.max(...ys)).toBeCloseTo(IN_LOT[i]!.y, 1); // the back bumper is nearest
        expect(Math.min(...ys)).toBeGreaterThan(178);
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
