import { NO_END, resolveEndDate, type EndDateInput } from './endDate';
import { NOW } from './fixtures.testutil';

const other = (month: string, day: string, year: string): EndDateInput => ({
  choice: 'other',
  month,
  day,
  year,
});
const pick = (choice: EndDateInput['choice']): EndDateInput => ({ ...NO_END, choice });

it('turns the quick choices into dates on the masjid calendar', () => {
  expect(resolveEndDate(NO_END, NOW)).toEqual({ date: null });
  expect(resolveEndDate(pick('3m'), NOW)).toEqual({ date: '2027-03-24' });
  expect(resolveEndDate(pick('6m'), NOW)).toEqual({ date: '2027-06-24' });
  expect(resolveEndDate(pick('1y'), NOW)).toEqual({ date: '2027-12-24' });
});

it('stays inside the month when the day does not exist there', () => {
  const end = resolveEndDate(pick('3m'), new Date('2026-11-30T17:00:00Z'));
  expect(end).toEqual({ date: '2027-02-28' });
});

it('accepts a real future date', () => {
  expect(resolveEndDate(other('3', '5', '2027'), NOW)).toEqual({ date: '2027-03-05' });
});

it.each([
  other('', '', ''),
  other('2', '30', '2027'),
  other('13', '1', '2027'),
  other('3', '5', '27'),
  other('12', '24', '2026'),
  other('1', '1', '2020'),
])('refuses %j', (input) => {
  expect(resolveEndDate(input, NOW)).toEqual({ error: expect.any(String) });
});

it('asks for a choice when there is none', () => {
  expect(resolveEndDate(pick(null), NOW)).toEqual({ error: 'Pick an end date.' });
});
