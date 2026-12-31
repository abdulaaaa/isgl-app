import type { ResolvedDay } from '../../domain/types';
import { decDays } from '../../notifications/fixtures.testutil';
import { dayMessage } from './shareDay';
import { buildTodayRows } from './viewModel';

const NOW = new Date('2026-12-23T16:30:00Z');
const message = (day: ResolvedDay) =>
  dayMessage(day.date, null, buildTodayRows(day, { duha: NOW }, NOW, false));
const on = (date: string) => decDays.find((d) => d.date === date)!;

describe('dayMessage', () => {
  it('lists the published times and where to find more, without calculated ones', () => {
    const text = message(on('2026-12-23'));
    expect(text).toMatch(
      /^ISGL prayer times\nWednesday 23 December\n\nFajr: Athan \d+:\d\d AM, Iqamah/,
    );
    expect(text).toMatch(/\nIsha: .*\n\nhttps:\/\/isgl-prayer\.web\.app$/);
    expect(text).not.toContain('Duha');
  });

  it('gives Jumu\u2019ah instead of Dhuhr on a Friday, and no name when it is unknown', () => {
    const day = on('2026-12-25');
    const [first] = day.jumuah;
    const text = message({
      ...day,
      jumuah: [
        { ...first!, khateeb: 'Br. Example' },
        { ...first!, khateeb: null },
      ],
    });
    expect(text).toMatch(/\nJumu\u2019ah: \d+:\d\d PM \(Br\. Example\), \d+:\d\d PM\n/);
    expect(text).not.toMatch(/Dhuhr|Unknown/);
  });

  it('leaves out an Iqamah that is not published', () => {
    const day = on('2026-12-23');
    const none = { fajr: null, dhuhr: null, asr: null, maghrib: null, isha: null };
    expect(message({ ...day, iqamah: none })).not.toContain('Iqamah');
  });
});
