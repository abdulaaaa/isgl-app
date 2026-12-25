import { canPick, dayCount, pick, type Range } from './range';

const today = '2026-12-23';
const none: Range = { start: null, end: null };
const started: Range = { start: '2027-01-04', end: null };

it('allows a start from today up to 60 days ahead', () => {
  expect(canPick(none, '2026-12-22', today)).toBe(false);
  expect(canPick(none, '2026-12-23', today)).toBe(true);
  expect(canPick(none, '2027-02-21', today)).toBe(true);
  expect(canPick(none, '2027-02-22', today)).toBe(false);
});

it('allows an end within 30 days of the start, even past the start limit', () => {
  expect(canPick(started, '2027-02-02', today)).toBe(true);
  expect(canPick(started, '2027-02-03', today)).toBe(false);
  expect(canPick({ start: '2027-02-21', end: null }, '2027-03-22', today)).toBe(true);
});

it('takes the start, then the end, then starts over', () => {
  const a = pick(none, '2027-01-04', today);
  expect(a).toEqual(started);
  const b = pick(a, '2027-01-08', today);
  expect(b).toEqual({ start: '2027-01-04', end: '2027-01-08' });
  expect(pick(b, '2027-01-12', today)).toEqual({ start: '2027-01-12', end: null });
  expect(pick(a, '2027-01-01', today)).toEqual({ start: '2027-01-01', end: null });
  expect(pick(none, '2026-12-01', today)).toEqual(none);
  expect(dayCount('2027-01-04', '2027-01-08')).toBe(5);
});
