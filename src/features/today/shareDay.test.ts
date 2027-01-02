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

  const none = { fajr: null, dhuhr: null, asr: null, maghrib: null, isha: null };

  it('says when the Iqamah times are not published', () => {
    const text = message({ ...on('2026-12-23'), iqamah: none });
    expect(text).not.toContain(', Iqamah');
    expect(text).toContain('\n\nIqamah times aren\u2019t out yet\n\nhttps://');
    expect(message(on('2026-12-23'))).not.toContain('out yet');
  });

  it('says on a Friday that Jumu\u2019ah is not published either', () => {
    const text = message({ ...on('2026-12-25'), iqamah: none, jumuah: [] });
    expect(text).toContain('\nIqamah and Jumu\u2019ah times aren\u2019t out yet\n');
  });

  it('says why Dhuhr is later on a Sunday School day', () => {
    const text = message({ ...on('2026-12-20'), dhuhrForSchool: true });
    expect(text).toMatch(/\nDhuhr: Athan .*, Iqamah \d+:\d\d PM \(due to Sunday School\)\n/);
  });
});
