import { DEFAULT_CONTENT } from '../../shared/content';
import { withSchoolDhuhr } from '../../shared/school';
import { MASJID } from '../config/masjid';
import { resolveDay } from '../domain/time';
import type { ResolvedDay } from '../domain/types';
import { at, decDayDocs, decDays } from './fixtures.testutil';
import {
  diffSnapshots,
  findDayChanges,
  headsUpFor,
  mergeSnapshots,
  revisionNotice,
  snapshotTimes,
} from './timeChanges';

/** December with some days' times edited, as ISGL might publish them. */
function editedDays(edit: (date: string) => Partial<Record<string, string>> | null): ResolvedDay[] {
  return decDayDocs.map((d) => {
    const e = edit(d.date);
    if (!e) return resolveDay(d, MASJID.timeZone);
    const { jumuah, ...iqamah } = e;
    return resolveDay(
      {
        ...d,
        iqamah: { ...d.iqamah, ...iqamah },
        jumuah: jumuah ? jumuah.split(',').map((t, i) => ({ ...d.jumuah[i]!, time: t })) : d.jumuah,
      },
      MASJID.timeZone,
    );
  });
}

describe('findDayChanges', () => {
  it('finds the Fajr move in the recorded December and ignores Maghrib following sunset', () => {
    const changes = findDayChanges(decDays);
    expect(changes).toContainEqual({
      date: '2026-12-15',
      changes: [{ name: 'Fajr Iqamah', from: '07:05', to: '07:15' }],
    });
    // Maghrib moves a minute most days; none of that is reported.
    expect(changes.flatMap((c) => c.changes).some((c) => c.name.startsWith('Maghrib'))).toBe(false);
  });

  it("finds a Jumu'ah change against the Friday before", () => {
    const fridays = decDayDocs.filter((d) => d.jumuah.length > 0).map((d) => d.date);
    const [, second] = fridays;
    const first = decDayDocs.find((d) => d.date === fridays[0])!;
    const moved = first.jumuah.map((j) => (j === first.jumuah[0] ? '13:45' : j.time)).join(',');
    const days = editedDays((date) => (date === second ? { jumuah: moved } : null));
    const change = findDayChanges(days).find((c) => c.date === second);
    expect(change?.changes).toEqual([
      { name: first.jumuah[0]!.label, from: first.jumuah[0]!.time, to: '13:45' },
    ]);
  });

  it('never compares across a missing day', () => {
    const gappy = decDays.filter((d) => d.date !== '2026-12-14');
    expect(findDayChanges(gappy).some((c) => c.date === '2026-12-15')).toBe(false);
  });
});

describe('headsUpFor', () => {
  it('fires at 8 PM the evening before, naming the change in plain words', () => {
    const h = headsUpFor({
      date: '2026-12-15',
      changes: [{ name: 'Fajr Iqamah', from: '07:05', to: '07:15' }],
    });
    expect(h.fireAt).toEqual(at('2026-12-14', '20:00'));
    expect(h.title).toBe('Fajr Iqamah changes tomorrow');
    expect(h.body).toBe('Fajr Iqamah 7:05 AM → 7:15 AM · ISGL');
  });

  it('uses a general title when several times change', () => {
    const h = headsUpFor({
      date: '2026-12-15',
      changes: [
        { name: 'Fajr Iqamah', from: '07:05', to: '07:15' },
        { name: 'Isha Iqamah', from: '19:15', to: '19:00' },
      ],
    });
    expect(h.title).toBe('Prayer times change tomorrow');
    expect(h.body).toBe('Fajr Iqamah 7:05 AM → 7:15 AM · Isha Iqamah 7:15 PM → 7:00 PM · ISGL');
  });
});

describe('revisions', () => {
  const today = '2026-12-10';

  it('reports an upcoming Iqamah that ISGL edited after it was seen', () => {
    const before = snapshotTimes(decDays, today);
    const after = snapshotTimes(
      editedDays((d) => (d === '2026-12-16' ? { isha: '19:45' } : null)),
      today,
    );
    const was = before['2026-12-16']!.isha!;
    expect(diffSnapshots(before, after, today)).toEqual([
      { date: '2026-12-16', name: 'Isha Iqamah', from: was, to: '19:45' },
    ]);
  });

  it('ignores past days, one-minute drift and days not seen before', () => {
    const before = snapshotTimes(decDays, '2026-12-01');
    const after = snapshotTimes(
      editedDays((d) =>
        d === '2026-12-05'
          ? { isha: '20:30' } // before today
          : d === '2026-12-20'
            ? { maghrib: '17:37' } // 17:36 -> 17:37
            : null,
      ),
      '2026-12-01',
    );
    delete before['2026-12-28'];
    expect(diffSnapshots(before, after, today)).toEqual([]);
  });

  it('keeps only today and later when merging, with fresh values winning', () => {
    const merged = mergeSnapshots(
      { '2026-12-09': { fajr: '07:05' }, '2026-12-11': { fajr: '07:05' } },
      { '2026-12-11': { fajr: '07:15' } },
      today,
    );
    expect(merged).toEqual({ '2026-12-11': { fajr: '07:15' } });
  });

  it('summarises many revisions in one notice', () => {
    const revs = ['11', '12', '13', '14', '15'].map((d) => ({
      date: `2026-12-${d}`,
      name: 'Fajr Iqamah',
      from: '07:05',
      to: '07:15',
    }));
    const n = revisionNotice(revs);
    expect(n.title).toBe('ISGL updated prayer times');
    expect(n.body).toBe(
      'Fri, Dec 11: Fajr Iqamah 7:05 AM → 7:15 AM · Sat, Dec 12: Fajr Iqamah 7:05 AM → 7:15 AM · ' +
        'Sun, Dec 13: Fajr Iqamah 7:05 AM → 7:15 AM · and 2 more',
    );
    expect(revisionNotice(revs.slice(0, 1)).title).toBe('ISGL updated a prayer time');
  });
});

describe('Sunday School', () => {
  // Dec 6 and 13 are Sundays with school.
  const usual = decDays;
  const days = decDayDocs.map((d) =>
    resolveDay(withSchoolDhuhr(d, DEFAULT_CONTENT.school), MASJID.timeZone),
  );

  it('is given as the reason the evening before, and Monday says nothing', () => {
    const changes = findDayChanges(days);
    const sunday = changes.find((c) => c.date === '2026-12-13')!;
    expect(sunday.changes).toEqual([
      { name: 'Dhuhr Iqamah', from: '13:30', to: '14:10', why: 'due to Sunday School' },
    ]);
    expect(headsUpFor(sunday).body).toBe(
      'Dhuhr Iqamah 1:30 PM → 2:10 PM due to Sunday School · ISGL',
    );
    expect(changes.some((c) => c.date === '2026-12-14')).toBe(false);
  });

  it('is given as the reason when a time already seen moves for it', () => {
    const revs = diffSnapshots(
      snapshotTimes(usual, '2026-12-10'),
      snapshotTimes(days, '2026-12-10'),
      '2026-12-10',
    );
    expect(revs).toHaveLength(1);
    expect(revisionNotice(revs).body).toBe(
      'Sun, Dec 13: Dhuhr Iqamah 1:30 PM → 2:10 PM due to Sunday School',
    );
  });
});
