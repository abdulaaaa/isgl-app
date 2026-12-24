import { moonPhaseName, moonSummary } from './moonPhase';

const W = 0.0339;
describe('moonPhaseName', () => {
  it.each([
    [0, 'New moon'],
    [W - 0.001, 'New moon'],
    [1 - W + 0.001, 'New moon'],
    [0.999, 'New moon'],
    [W + 0.001, 'Waxing crescent'],
    [0.15, 'Waxing crescent'],
    [0.25 - W - 0.001, 'Waxing crescent'],
    [0.25 - W + 0.001, 'First quarter'],
    [0.25, 'First quarter'],
    [0.25 + W - 0.001, 'First quarter'],
    [0.25 + W + 0.001, 'Waxing gibbous'],
    [0.5 - W - 0.001, 'Waxing gibbous'],
    [0.5, 'Full moon'],
    [0.5 + W + 0.001, 'Waning gibbous'],
    [0.75 - W - 0.001, 'Waning gibbous'],
    [0.75, 'Last quarter'],
    [0.75 + W + 0.001, 'Waning crescent'],
    [1 - W - 0.001, 'Waning crescent'],
  ])('%p -> %s', (p, name) => {
    expect(moonPhaseName(p)).toBe(name);
  });
});

describe('moonSummary', () => {
  it('rounds percent and builds a11y text', () => {
    expect(moonSummary(0.4, 0.8173)).toEqual({
      name: 'Waxing gibbous',
      percentLit: 82,
      a11y: 'Waxing gibbous moon, 82 percent lit',
    });
  });
  it('clamps percent', () => {
    expect(moonSummary(0.5, 1.2).percentLit).toBe(100);
    expect(moonSummary(0, -1).percentLit).toBe(0);
  });
});
