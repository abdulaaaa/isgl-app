import fixtureJson from '../../functions/test/fixtures/masjidal-2026-12.json';
import type { DayScheduleDoc } from '../../shared/schema';
import { buildTimeline, formatRemaining, getCountdownState, splitRemaining } from './countdown';
import { resolveDay } from './time';
import type { ResolvedDay } from './types';

const TZ = 'America/Indiana/Indianapolis';

interface RawDay {
  date: string;
  hijri_date: string;
  hijri_month: string;
  salah: Record<string, string>;
  iqamah: Record<string, string>;
}

const MONTHS: Record<string, string> = { Dec: '12' };

function to24(t: string | undefined): string | null {
  if (!t || t === 'N/A') return null;
  const m = /^(\d+):(\d+) (AM|PM)$/.exec(t)!;
  let h = Number(m[1]) % 12;
  if (m[3] === 'PM') h += 12;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

function toDoc(raw: RawDay): DayScheduleDoc {
  const m = /, (\w+) (\d+), (\d+)$/.exec(raw.date)!;
  const date = `${m[3]}-${MONTHS[m[1]!]}-${m[2]!.padStart(2, '0')}`;
  const s = raw.salah;
  const q = raw.iqamah;
  const jumuah: DayScheduleDoc['jumuah'] = [];
  (['jummah1', 'jummah2', 'jummah3'] as const).forEach((k, i) => {
    const t = to24(q[k]);
    if (t) jumuah.push({ label: `${['1st', '2nd', '3rd'][i]} Jumu'ah`, time: t });
  });
  return {
    date,
    hijri: null,
    athan: {
      fajr: to24(s.fajr),
      sunrise: to24(s.sunrise),
      dhuhr: to24(s.zuhr),
      asr: to24(s.asr),
      maghrib: to24(s.maghrib),
      isha: to24(s.isha),
    },
    iqamah: {
      fajr: to24(q.fajr),
      dhuhr: to24(q.zuhr),
      asr: to24(q.asr),
      maghrib: to24(q.maghrib),
      isha: to24(q.isha),
    },
    jumuah,
  };
}

const fixture = fixtureJson as unknown as { data: { timings: RawDay[] } };
const days: ResolvedDay[] = fixture.data.timings.map((r) => resolveDay(toDoc(r), TZ));
const timeline = buildTimeline(days);

// Indianapolis is EST (UTC-5) in December.
const at = (date: string, hhmm: string, sec = '00') => new Date(`${date}T${hhmm}:${sec}-05:00`);

describe('buildTimeline', () => {
  it('is sorted with stable ids', () => {
    for (let i = 1; i < timeline.length; i++) {
      expect(timeline[i]!.at.getTime()).toBeGreaterThanOrEqual(timeline[i - 1]!.at.getTime());
    }
    expect(timeline.find((e) => e.id === '2026-12-01:athan:fajr')).toBeDefined();
  });

  it("omits Dhuhr iqamah on Fridays but keeps the athan and Jumu'ah events", () => {
    const fri = timeline.filter((e) => e.localDate === '2026-12-25');
    expect(fri.some((e) => e.kind === 'iqamah' && e.prayer === 'dhuhr')).toBe(false);
    expect(fri.some((e) => e.kind === 'athan' && e.prayer === 'dhuhr')).toBe(true);
    expect(fri.filter((e) => e.kind === 'jumuah').map((e) => e.label)).toEqual([
      "1st Jumu'ah",
      "2nd Jumu'ah",
    ]);
    const thu = timeline.filter((e) => e.localDate === '2026-12-24');
    expect(thu.some((e) => e.kind === 'iqamah' && e.prayer === 'dhuhr')).toBe(true);
    expect(thu.some((e) => e.kind === 'jumuah')).toBe(false);
  });

  it('includes calculated duha only when given', () => {
    const d = new Date('2026-12-24T14:00:00Z');
    const tl = buildTimeline(days.slice(0, 2), { duha: { '2026-12-01': d, '2026-12-02': null } });
    const duha = tl.filter((e) => e.kind === 'duha');
    expect(duha).toHaveLength(1);
    expect(duha[0]!.source).toBe('calculated');
    expect(buildTimeline(days.slice(0, 2)).some((e) => e.kind === 'duha')).toBe(false);
  });

  it('skips null times', () => {
    const doc = toDoc(fixture.data.timings[0]!);
    doc.iqamah.asr = null;
    const tl = buildTimeline([resolveDay(doc, TZ)]);
    expect(tl.some((e) => e.kind === 'iqamah' && e.prayer === 'asr')).toBe(false);
  });
});

describe('getCountdownState', () => {
  it('before Dhuhr athan the target is Dhuhr athan', () => {
    const s = getCountdownState(at('2026-12-24', '12:00'), timeline);
    expect(s.next?.id).toBe('2026-12-24:athan:dhuhr');
    expect(s.phase).toBe('toAthan');
    expect(s.upcomingPrayer).toBe('dhuhr');
    expect(s.period?.kind).toBe('sunrise');
  });

  it('between athan and iqamah the target is Dhuhr iqamah', () => {
    const s = getCountdownState(at('2026-12-24', '12:50'), timeline);
    expect(s.next?.id).toBe('2026-12-24:iqamah:dhuhr');
    expect(s.phase).toBe('toIqamah');
    expect(s.period).toMatchObject({ kind: 'dhuhr', label: 'Dhuhr' });
  });

  it("after Isha iqamah the target is tomorrow's Fajr athan", () => {
    const s = getCountdownState(at('2026-12-24', '20:00'), timeline);
    expect(s.next?.id).toBe('2026-12-25:athan:fajr');
    expect(s.period?.kind).toBe('isha');
    expect(s.upcomingPrayer).toBe('fajr');
  });

  it("on Friday the target is Jumu'ah and never Dhuhr iqamah", () => {
    const early = getCountdownState(at('2026-12-25', '12:00'), timeline);
    expect(early.next).toMatchObject({ kind: 'jumuah', label: "1st Jumu'ah" });
    expect(early.phase).toBe('toJumuah');
    expect(early.upcomingPrayer).toBe('jumuah');

    // After Dhuhr athan (12:48): first congregation still in the future is the 2nd (13:30).
    const afterAthan = getCountdownState(at('2026-12-25', '12:50'), timeline);
    expect(afterAthan.next).toMatchObject({ kind: 'jumuah', label: "2nd Jumu'ah" });
    expect(afterAthan.period).toMatchObject({ kind: 'jumuah', label: "Jumu'ah" });

    // Sweep the day: the target is never Dhuhr iqamah.
    for (let m = 0; m < 24 * 60; m += 5) {
      const s = getCountdownState(
        new Date(at('2026-12-25', '00:00').getTime() + m * 60000),
        timeline,
      );
      expect(s.next?.id).not.toBe('2026-12-25:iqamah:dhuhr');
    }
    const after = getCountdownState(at('2026-12-25', '13:31'), timeline);
    expect(after.next?.id).toBe('2026-12-25:athan:asr');
  });

  it("the Jumu'ah period begins at the first congregation, even before Dhuhr athan", () => {
    // ISGL winter schedule: 1st Jumu'ah 12:45 precedes Dhuhr athan 12:48.
    const s = getCountdownState(at('2026-12-25', '12:46'), timeline);
    expect(s.period).toMatchObject({ kind: 'jumuah', label: "Jumu'ah" });
    expect(s.period?.startedAt).toEqual(at('2026-12-25', '12:45'));
    // Dhuhr athan at 12:48 must not restart the period.
    const later = getCountdownState(at('2026-12-25', '12:50'), timeline);
    expect(later.period?.startedAt).toEqual(at('2026-12-25', '12:45'));
  });

  it("starts the Jumu'ah period when Dhuhr athan is missing", () => {
    const friday = days.find((d) => d.date === '2026-12-25')!;
    const noDhuhr: ResolvedDay = { ...friday, athan: { ...friday.athan, dhuhr: null } };
    const tl = buildTimeline([noDhuhr]);
    const s = getCountdownState(at('2026-12-25', '13:35'), tl);
    expect(s.period).toMatchObject({ kind: 'jumuah', startedAt: at('2026-12-25', '12:45') });
  });

  it('period boundaries are inclusive at the start', () => {
    const athan = at('2026-12-24', '12:47');
    const sec = (d: Date, n: number) => new Date(d.getTime() + n * 1000);
    const before = getCountdownState(sec(athan, -1), timeline);
    expect(before.period?.kind).toBe('sunrise');
    expect(before.next?.id).toBe('2026-12-24:athan:dhuhr');
    const exact = getCountdownState(athan, timeline);
    expect(exact.period).toMatchObject({ kind: 'dhuhr', startedAt: athan });
    expect(exact.next?.id).toBe('2026-12-24:iqamah:dhuhr');
    expect(exact.remainingMs).toBe(43 * 60 * 1000);
    // Iqamah does not start a new period; at exactly iqamah the next event is Asr athan.
    const iq = getCountdownState(at('2026-12-24', '13:30'), timeline);
    expect(iq.period?.kind).toBe('dhuhr');
    expect(iq.next?.id).toBe('2026-12-24:athan:asr');
    expect(iq.remainingMs).toBeGreaterThan(0);
  });

  it('rolls over midnight to the next day Fajr', () => {
    const s = getCountdownState(at('2026-12-24', '23:59', '59'), timeline);
    expect(s.next?.id).toBe('2026-12-25:athan:fajr');
    expect(s.remainingMs).toBe(6 * 3600_000 + 47 * 60_000 + 1000);
    const after = getCountdownState(at('2026-12-25', '00:00', '00'), timeline);
    expect(after.period?.kind).toBe('isha');
    expect(after.next?.id).toBe('2026-12-25:athan:fajr');
  });

  it('returns next null and remainingMs null past the last event', () => {
    const s = getCountdownState(at('2027-01-05', '12:00'), timeline);
    expect(s.next).toBeNull();
    expect(s.remainingMs).toBeNull();
    expect(s.phase).toBeNull();
    expect(s.upcomingPrayer).toBeNull();
    expect(s.period?.kind).toBe('isha');
  });

  it('has a null period before the first event', () => {
    const s = getCountdownState(at('2026-11-30', '12:00'), timeline);
    expect(s.period).toBeNull();
    expect(s.next?.id).toBe('2026-12-01:athan:fajr');
  });

  it('counts down to Dhuhr through sunrise and Duha, which are periods but no prayers', () => {
    const d = at('2026-12-24', '08:30');
    const tl = buildTimeline(days, { duha: { '2026-12-24': d } });
    const a = getCountdownState(at('2026-12-24', '07:20'), tl);
    expect(a.period?.kind).toBe('fajr');
    const b = getCountdownState(at('2026-12-24', '08:10'), tl);
    expect(b.period?.kind).toBe('sunrise');
    expect(getCountdownState(d, tl).period?.kind).toBe('duha');
    for (const s of [b, getCountdownState(d, tl)]) {
      expect(s.phase).toBe('toAthan');
      expect(s.upcomingPrayer).toBe('dhuhr');
    }
  });

  it('measures real elapsed time across the DST spring-forward night', () => {
    const mk = (date: string, weekday: number): ResolvedDay =>
      resolveDay(
        {
          date,
          hijri: null,
          athan: {
            fajr: '06:00',
            sunrise: '07:20',
            dhuhr: '13:00',
            asr: '16:00',
            maghrib: '19:00',
            isha: '20:30',
          },
          iqamah: { fajr: '06:20', dhuhr: '13:30', asr: '16:30', maghrib: '19:10', isha: '21:00' },
          jumuah: [],
        },
        TZ,
      );
    const tl = buildTimeline([mk('2026-03-07', 6), mk('2026-03-08', 0)]);
    // 01:00 EST on Mar 8 = 06:00Z. Fajr 06:00 EDT = 10:00Z. Wall clock says 5h; real is 4h.
    const s = getCountdownState(new Date('2026-03-08T06:00:00Z'), tl);
    expect(s.next?.id).toBe('2026-03-08:athan:fajr');
    expect(s.remainingMs).toBe(4 * 3600_000);
    expect(s.period?.kind).toBe('isha');
  });
});

describe('formatRemaining', () => {
  it('gives hours and minutes, without seconds', () => {
    expect(formatRemaining(3600_000 + 5 * 60_000)).toEqual({
      h: 1,
      m: 5,
      text: '1h 05m',
      a11y: '1 hour, 5 minutes',
    });
  });
  it('omits hours when zero', () => {
    expect(formatRemaining(5 * 60_000)).toMatchObject({ text: '5m', a11y: '5 minutes' });
  });
  it('counts a started minute, so the clock time plus the countdown is the prayer time', () => {
    expect(formatRemaining(5 * 60_000 + 1000).text).toBe('6m');
    expect(formatRemaining(59 * 60_000 + 1000)).toMatchObject({ text: '1h 00m', a11y: '1 hour' });
  });
  it('counts seconds only in the last minute', () => {
    expect(formatRemaining(60_001).text).toBe('2m');
    expect(formatRemaining(60_000)).toMatchObject({ text: '1m', a11y: '1 minute' });
    expect(formatRemaining(59_000)).toMatchObject({ text: '59s', a11y: '59 seconds' });
    expect(formatRemaining(9000).text).toBe('9s');
    expect(formatRemaining(1000)).toMatchObject({ text: '1s', a11y: '1 second' });
  });
  it('handles zero and negatives', () => {
    expect(formatRemaining(0)).toMatchObject({ text: '0s', a11y: '0 seconds' });
    expect(formatRemaining(-5).text).toBe('0s');
  });
});

describe('splitRemaining', () => {
  it.each([
    [0, 0, 0, 0],
    [1000, 0, 0, 1],
    [59_000, 0, 0, 59],
    [60_000, 0, 1, 0],
    [3_600_000, 1, 0, 0],
    [4_620_000, 1, 17, 0],
    [4_621_000, 1, 17, 1],
  ])('%d ms is %d h %d min %d s', (ms, h, m, s) => {
    expect(splitRemaining(ms)).toEqual({ h, m, s });
  });

  it('never runs below zero', () => {
    expect(splitRemaining(-5000)).toEqual({ h: 0, m: 0, s: 0 });
  });
});
