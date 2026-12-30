import type { DayScheduleDoc } from '../../shared/schema';
import { checkIqamahs } from './iqamahCheck';
import { addLocalDays } from './time';

type Change = {
  athan?: Partial<DayScheduleDoc['athan']>;
  iqamah?: Partial<DayScheduleDoc['iqamah']>;
};

const day = (date: string, { athan, iqamah }: Change = {}): DayScheduleDoc => ({
  date,
  hijri: null,
  athan: {
    fajr: '06:49',
    sunrise: '08:11',
    dhuhr: '12:51',
    asr: '15:13',
    maghrib: '17:33',
    isha: '18:53',
    ...athan,
  },
  iqamah: {
    fajr: '07:15',
    dhuhr: '13:30',
    asr: '15:30',
    maghrib: '17:43',
    isha: '19:30',
    ...iqamah,
  },
  jumuah: [],
});
const from = (start: string, changes: Change[]) =>
  changes.map((c, i) => day(addLocalDays(start, i), c));
const asr = (...times: string[]) => times.map((t) => ({ athan: { asr: t } }));

it('has nothing to say about times that work', () => {
  expect(checkIqamahs(from('2027-01-01', [{}, {}, {}]))).toEqual([]);
  expect(checkIqamahs([])).toEqual([]);
});

it('finds the Asr that ISGL published for the end of January 2027', () => {
  // The real Athan times from Jan 18 to Jan 31; the Iqamah stays at 3:30 PM.
  const days = from(
    '2027-01-18',
    asr('15:29', '15:30', '15:31', '15:32', '15:33', '15:34', '15:35', '15:36', '15:37').concat(
      asr('15:38', '15:40', '15:41', '15:42', '15:43'),
    ),
  );
  expect(checkIqamahs(days)).toEqual([
    {
      prayer: 'asr',
      problem: 'early',
      iqamah: '15:30',
      from: '2027-01-19',
      to: '2027-01-31',
      tightFrom: '2027-01-18',
      against: '15:43',
      suggestion: '16:00',
      afterClass: { time: '16:30', classEnds: '16:20' },
    },
  ]);
});

it('reports a short gap on its own when the Athan never passes the Iqamah', () => {
  const [issue, ...others] = checkIqamahs(from('2027-01-11', asr('15:20', '15:21', '15:22')));
  expect(others).toEqual([]);
  expect(issue).toMatchObject({ problem: 'tight', from: '2027-01-12', to: '2027-01-13' });
});

it('starts a new issue when the Iqamah changes or a good day comes between', () => {
  const late = { athan: { asr: '15:40' } };
  const moved = { athan: { asr: '16:05' }, iqamah: { asr: '16:00' } };
  expect(checkIqamahs(from('2027-01-18', [late, moved])).map((i) => i.iqamah)).toEqual([
    '15:30',
    '16:00',
  ]);
  expect(checkIqamahs(from('2027-01-18', [late, {}, late]))).toHaveLength(2);
});

it('moves Fajr earlier as sunrise does, and never before its Athan', () => {
  const spring = { athan: { fajr: '06:00', sunrise: '07:20' }, iqamah: { fajr: '07:00' } };
  expect(checkIqamahs([day('2027-02-20', spring)])).toMatchObject([
    { prayer: 'fajr', problem: 'late', against: '07:20', suggestion: '06:10', afterClass: null },
  ]);
  const autumn = { athan: { fajr: '07:20', sunrise: '08:40' } };
  expect(checkIqamahs([day('2026-10-30', autumn)])).toMatchObject([
    { prayer: 'fajr', problem: 'early', suggestion: '07:30' },
  ]);
});

it('says so when no single time works', () => {
  const days = from('2027-03-13', [
    { athan: { fajr: '05:20', sunrise: '06:20' }, iqamah: { fajr: '06:00' } },
    { athan: { fajr: '06:18', sunrise: '07:18' }, iqamah: { fajr: '06:00' } },
  ]);
  expect(checkIqamahs(days).map((i) => [i.problem, i.suggestion])).toEqual([
    ['late', null],
    ['early', '06:30'],
  ]);
});

it('passes over Dhuhr on Fridays, without ending the run', () => {
  const late = { athan: { dhuhr: '13:52' } };
  // Thursday to Saturday.
  expect(checkIqamahs(from('2027-07-22', [late, late, late]))).toMatchObject([
    {
      prayer: 'dhuhr',
      from: '2027-07-22',
      to: '2027-07-24',
      suggestion: '14:15',
      afterClass: { time: '14:30', classEnds: '14:20' },
    },
  ]);
  expect(checkIqamahs(from('2027-07-23', [late]))).toEqual([]);
});

it('allows Maghrib soon after its Athan', () => {
  const gap = (iqamah: string) =>
    checkIqamahs([day('2027-01-04', { iqamah: { maghrib: iqamah } })]);
  expect(gap('17:38')).toEqual([]);
  expect(gap('17:36')).toMatchObject([{ prayer: 'maghrib', problem: 'tight' }]);
});

it('does not guess when a time is missing or Isha is after midnight', () => {
  expect(checkIqamahs([day('2027-01-04', { iqamah: { asr: null } })])).toEqual([]);
  expect(checkIqamahs([day('2027-01-04', { athan: { asr: null } })])).toEqual([]);
  expect(checkIqamahs([day('2027-06-20', { iqamah: { isha: '00:10' } })])).toEqual([]);
});
