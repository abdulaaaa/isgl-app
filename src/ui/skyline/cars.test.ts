import { type CarLook, PARKED, parkedCars } from './cars';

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

describe('parked cars', () => {
  it('draws every car in its own paint', () => {
    const drawn = parkedCars(LOOK);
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

  it('leaves space between bumpers and fits them all on a phone', () => {
    for (const row of new Set(PARKED.map((p) => p.y))) {
      const cars = PARKED.filter((p) => p.y === row).sort((a, b) => a.x - b.x);
      let free = 0;
      for (const { car, x, size } of cars) {
        expect(x).toBeGreaterThanOrEqual(free);
        free = x + car.length * size + 3;
      }
      expect(free).toBeLessThan(390);
    }
  });

  it('darkens the paint at night and puts snow on the roofs', () => {
    const night = parkedCars({ ...LOOK, tint: '#000040', amount: 0.5 }).join('');
    expect(night).not.toContain('#9c2430');
    const snowy = parkedCars({ ...LOOK, snow: '#FAFBFC' });
    expect(snowy.every((svg) => svg.includes('#FAFBFC'))).toBe(true);
    expect(parkedCars(LOOK).join('')).not.toContain('#FAFBFC');
  });
});
