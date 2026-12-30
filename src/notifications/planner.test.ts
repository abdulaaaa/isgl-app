import { MAX_SCHEDULED, planNotifications } from './planner';
import { allOn, at, decDays, decExtras, notif } from './fixtures.testutil';

const plan = (now: Date, settings = allOn()) =>
  planNotifications({ now, days: decDays, extras: decExtras, settings });

const NOW = at('2026-12-01', '00:00');

describe('planNotifications', () => {
  it('returns nothing when notifications are disabled', () => {
    expect(plan(NOW, { ...allOn(), enabled: false })).toEqual([]);
  });

  it('caps at 60, sorted nearest first, keepAlive last and after every real reminder', () => {
    const p = plan(NOW);
    expect(p.length).toBeLessThanOrEqual(MAX_SCHEDULED);
    expect(p.length).toBe(MAX_SCHEDULED);
    for (let i = 1; i < p.length; i++) {
      expect(p[i]!.fireAt.getTime()).toBeGreaterThanOrEqual(p[i - 1]!.fireAt.getTime());
    }
    const last = p[p.length - 1]!;
    expect(last.kind).toBe('keepAlive');
    expect(last.title).toBe('Open ISGL to keep prayer reminders coming');
    expect(p.filter((x) => x.kind === 'keepAlive')).toHaveLength(1);
    expect(last.fireAt.getTime() - p[p.length - 2]!.fireAt.getTime()).toBe(60_000);
    expect(new Set(p.map((x) => x.id)).size).toBe(p.length);
  });

  it('adds a keepAlive after the last real reminder when the data runs out', () => {
    const p = planNotifications({
      now: at('2026-12-30', '00:00'),
      days: decDays,
      extras: decExtras,
      settings: allOn(),
    });
    expect(p.length).toBeLessThan(MAX_SCHEDULED);
    expect(p[p.length - 1]!.kind).toBe('keepAlive');
  });

  it('uses the configured lead exactly', () => {
    const s = notif();
    s.prayers.asr = { athan: true, athanLeadMinutes: 10, iqamah: true, iqamahLeadMinutes: 5 };
    for (const k of ['fajr', 'dhuhr', 'maghrib', 'isha'] as const) s.prayers[k].athan = false;
    const p = plan(NOW, s);
    const asrAthan = p.find((x) => x.id === '2026-12-01:athan:asr:10')!;
    expect(asrAthan.fireAt).toEqual(at('2026-12-01', '14:53'));
    expect(asrAthan.title).toBe('Asr in 10 minutes');
    expect(asrAthan.eventAt).toEqual(at('2026-12-01', '15:03'));
    const asrIqamah = p.find((x) => x.id === '2026-12-01:iqamah:asr:5')!;
    expect(asrIqamah.fireAt).toEqual(at('2026-12-01', '15:25'));
    expect(asrIqamah.title).toBe('Asr Iqamah in 5 minutes');
  });

  it('titles a zero lead as the event itself', () => {
    const p = plan(NOW);
    expect(p.find((x) => x.id === '2026-12-01:athan:asr:0')!.title).toBe('Asr Athan');
  });

  it("Friday: Jumu'ah reminder 60 min before 12:45 and no Dhuhr iqamah", () => {
    const p = plan(at('2026-12-25', '00:00'));
    const j = p.filter((x) => x.kind === 'jumuah');
    expect(j).toHaveLength(1);
    expect(j[0]!.fireAt).toEqual(at('2026-12-25', '11:45'));
    expect(j[0]!.eventAt).toEqual(at('2026-12-25', '12:45'));
    expect(p.some((x) => x.id.startsWith('2026-12-25:iqamah:dhuhr'))).toBe(false);
    expect(p.some((x) => x.id.startsWith('2026-12-24:iqamah:dhuhr'))).toBe(false);
  });

  it("Friday perCongregation gives one reminder per Jumu'ah", () => {
    const s = allOn();
    s.jumuah = { enabled: true, leadMinutes: 60, perCongregation: true };
    const j = plan(at('2026-12-25', '00:00'), s).filter((x) => x.kind === 'jumuah');
    expect(j.map((x) => x.fireAt)).toEqual([at('2026-12-25', '11:45'), at('2026-12-25', '12:30')]);
    expect(new Set(j.map((x) => x.id)).size).toBe(2);
  });

  it("omits Jumu'ah reminders when disabled", () => {
    const s = allOn();
    s.jumuah.enabled = false;
    expect(plan(at('2026-12-25', '00:00'), s).some((x) => x.kind === 'jumuah')).toBe(false);
  });

  it('skips reminders whose fire time has passed', () => {
    const now = at('2026-12-23', '13:00');
    const p = plan(now);
    for (const x of p) expect(x.fireAt.getTime()).toBeGreaterThan(now.getTime());
    expect(p.some((x) => x.id.startsWith('2026-12-23:athan:dhuhr'))).toBe(false);
    expect(p.some((x) => x.id === '2026-12-23:athan:asr:0')).toBe(true);
  });

  it('skips a reminder exactly at now', () => {
    const asr = decDays[22]!.athan.asr!;
    const p = planNotifications({ now: asr, days: decDays, extras: decExtras, settings: allOn() });
    expect(p.some((x) => x.id === '2026-12-23:athan:asr:0')).toBe(false);
  });

  it('is silent when sound is silent', () => {
    expect(plan(NOW).every((x) => x.sound)).toBe(true);
    expect(plan(NOW, { ...allOn(), sound: 'silent' }).every((x) => !x.sound)).toBe(true);
  });

  it('formats body time in the masjid zone, not the machine zone', () => {
    const p = plan(NOW);
    const asr = p.find((x) => x.id === '2026-12-01:athan:asr:0')!;
    expect(asr.body).toContain('3:03 PM');
    expect(asr.body).toContain('ISGL');
  });

  it('includes only enabled toggles', () => {
    const s = notif();
    for (const k of Object.keys(s.prayers) as (keyof typeof s.prayers)[]) {
      s.prayers[k].athan = false;
    }
    s.extras.sunrise = true;
    s.timeChanges = false;
    const kinds = new Set(plan(NOW, s).map((x) => x.kind));
    expect(kinds).toEqual(new Set(['sunrise', 'jumuah', 'keepAlive']));
  });

  it('has stable ids across replans', () => {
    const a = plan(NOW).map((x) => x.id);
    const b = plan(at('2026-12-01', '00:05')).map((x) => x.id);
    expect(b).toEqual(a);
  });

  it('invents nothing for days with missing data', () => {
    const days = decDays.map((d) => ({
      ...d,
      athan: { ...d.athan, asr: null },
      iqamah: { ...d.iqamah, asr: null },
    }));
    const p = planNotifications({ now: NOW, days, extras: decExtras, settings: allOn() });
    expect(p.some((x) => x.id.includes(':asr:'))).toBe(false);
  });

  it('returns no keepAlive when there is nothing to remind about', () => {
    expect(planNotifications({ now: NOW, days: [], extras: {}, settings: allOn() })).toEqual([]);
  });

  it('schedules a heads-up the evening before an Iqamah moves', () => {
    const s = notif();
    const p = plan(at('2026-12-10', '00:00'), s);
    const h = p.find((x) => x.id === 'timeChange:2026-12-15')!;
    expect(h.kind).toBe('timeChange');
    expect(h.fireAt).toEqual(at('2026-12-14', '20:00'));
    expect(h.title).toBe('Fajr Iqamah changes tomorrow');
    expect(p.filter((x) => x.kind === 'timeChange').every((x) => !x.body.includes('Maghrib'))).toBe(
      true,
    );
  });

  it('leaves heads-ups out when time-change alerts are off or the evening has passed', () => {
    expect(
      plan(at('2026-12-10', '00:00'), notif({ timeChanges: false })).some(
        (x) => x.kind === 'timeChange',
      ),
    ).toBe(false);
    expect(
      plan(at('2026-12-14', '20:01'), notif()).some((x) => x.id === 'timeChange:2026-12-15'),
    ).toBe(false);
  });
});

it('says why in the Dhuhr Iqamah reminder on a day with Sunday School', () => {
  const days = decDays.map((d) =>
    d.date === '2026-12-13'
      ? { ...d, iqamah: { ...d.iqamah, dhuhr: at(d.date, '14:10') }, dhuhrForSchool: true as const }
      : d,
  );
  const plan = planNotifications({
    now: at('2026-12-12', '21:00'),
    days,
    extras: {},
    settings: allOn(),
  });
  const dhuhr = plan.filter((p) => p.kind === 'iqamah' && p.id.includes('dhuhr'));
  const body = (date: string) => dhuhr.find((p) => p.id.startsWith(date))!.body;
  expect(body('2026-12-13')).toBe('Dhuhr Iqamah at 2:10 PM due to Sunday School · ISGL');
  expect(body('2026-12-14')).not.toContain('School');
});
