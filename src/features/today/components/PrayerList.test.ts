import type { TodayRow } from '../viewModel';
import { railPieces } from './PrayerList';

const row = (id: TodayRow['id'], state: TodayRow['state']): TodayRow => ({
  id,
  label: id,
  athan: '1:00 PM',
  iqamah: null,
  state,
  a11yLabel: id,
});

describe('railPieces', () => {
  it('is solid through passed rows, splits at the current one, faint after', () => {
    const r = railPieces([row('fajr', 'passed'), row('dhuhr', 'current'), row('asr', 'next')]);
    expect(r).toEqual([
      { above: 'solid', below: 'solid', dot: 'none' },
      { above: 'solid', below: 'faint', dot: 'middle' },
      { above: 'faint', below: 'faint', dot: 'none' },
    ]);
  });

  it('puts the dot above the first row before Fajr', () => {
    const r = railPieces([row('fajr', 'next'), row('dhuhr', 'future')]);
    expect(r?.[0]).toEqual({ above: 'faint', below: 'faint', dot: 'top' });
    expect(r?.[1]?.dot).toBe('none');
  });

  it('puts the dot above the next prayer between two, as during Duha', () => {
    const r = railPieces([row('fajr', 'passed'), row('dhuhr', 'next'), row('asr', 'future')]);
    expect(r?.map((p) => p.dot)).toEqual(['none', 'top', 'none']);
    expect(r?.[0]?.below).toBe('solid');
    expect(r?.[1]?.above).toBe('faint');
  });

  it('draws nothing for a day that is not today', () => {
    expect(railPieces([row('fajr', 'none'), row('dhuhr', 'none')])).toBeNull();
  });
});
