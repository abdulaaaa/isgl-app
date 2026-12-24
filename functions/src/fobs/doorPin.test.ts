import { currentPin } from './doorPin';

// All PINs here are invented.
const at = (iso: string) => Date.parse(iso);

const weekly = (over: Record<string, unknown> = {}) => ({
  id: 'w1',
  kind: 'weekly',
  weekday: 'Monday',
  startTime: '09:00',
  endTime: '10:00',
  activeFrom: '',
  activeUntil: '',
  pin: '1111',
  active: true,
  issues: [],
  ...over,
});

const range = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  kind: 'range',
  start: at('2027-06-07T09:00:00-04:00'),
  end: at('2027-06-07T10:00:00-04:00'),
  pin: '2222',
  active: true,
  issues: [],
  ...over,
});

const dir = (...rows: { id: string }[]) => ({
  schedules: Object.fromEntries(rows.map((row) => [row.id, row])),
});

const pinAt = (iso: string, ...rows: { id: string }[]) => {
  const result = currentPin(dir(...rows), at(iso));
  return result.kind === 'pin' ? result.pin : result.kind;
};

// 2027-06-07 is a Monday, in daylight time (-04:00).
const MONDAY = '2027-06-07T09:30:00-04:00';

describe('weekly schedules', () => {
  it('returns the pin, window and schedule id', () => {
    expect(currentPin(dir(weekly()), at(MONDAY))).toEqual({
      kind: 'pin',
      pin: '1111',
      start: at('2027-06-07T09:00:00-04:00'),
      end: at('2027-06-07T10:00:00-04:00'),
      scheduleId: 'w1',
    });
  });

  it('includes the start and excludes the end', () => {
    expect(pinAt('2027-06-07T08:59:59.999-04:00', weekly())).toBe('none');
    expect(pinAt('2027-06-07T09:00:00-04:00', weekly())).toBe('1111');
    expect(pinAt('2027-06-07T09:59:59.999-04:00', weekly())).toBe('1111');
    expect(pinAt('2027-06-07T10:00:00-04:00', weekly())).toBe('none');
  });

  it.each(['Monday', 'monday', 'MON', ' mon '])('accepts weekday %p', (weekday) => {
    expect(pinAt(MONDAY, weekly({ weekday }))).toBe('1111');
  });

  it.each([
    ['09:00:00', '10:00:00'],
    ['9:00 AM', '10:00 am'],
    ['9:00AM', '10:00:00 AM'],
  ])('accepts times %p to %p', (startTime, endTime) => {
    expect(pinAt(MONDAY, weekly({ startTime, endTime }))).toBe('1111');
  });

  it('reads 12 AM as midnight and 12 PM as noon', () => {
    const row = weekly({ startTime: '12:00 AM', endTime: '12:00 PM' });
    expect(pinAt('2027-06-07T00:00:00-04:00', row)).toBe('1111');
    expect(pinAt('2027-06-07T12:00:00-04:00', row)).toBe('none');
  });

  it('runs overnight into the next day', () => {
    const row = weekly({ startTime: '9:30 PM', endTime: '01:00' });
    expect(pinAt('2027-06-07T23:00:00-04:00', row)).toBe('1111');
    expect(pinAt('2027-06-08T00:59:00-04:00', row)).toBe('1111');
    expect(pinAt('2027-06-08T01:00:00-04:00', row)).toBe('none');
    expect(pinAt('2027-06-07T00:30:00-04:00', row)).toBe('none');
  });

  it('treats equal start and end as a full day', () => {
    const row = weekly({ startTime: '09:00', endTime: '09:00' });
    expect(pinAt('2027-06-08T08:59:00-04:00', row)).toBe('1111');
    expect(pinAt('2027-06-08T09:00:00-04:00', row)).toBe('none');
  });

  it('judges activation dates by the start day, inclusively', () => {
    const row = weekly({
      startTime: '22:00',
      endTime: '02:00',
      activeFrom: '2027-06-07',
      activeUntil: '2027-06-14',
    });
    expect(pinAt('2027-05-31T23:00:00-04:00', row)).toBe('none');
    expect(pinAt('2027-06-01T01:00:00-04:00', row)).toBe('none');
    expect(pinAt('2027-06-07T23:00:00-04:00', row)).toBe('1111');
    expect(pinAt('2027-06-15T01:00:00-04:00', row)).toBe('1111');
    expect(pinAt('2027-06-21T23:00:00-04:00', row)).toBe('none');
  });

  it.each([
    { weekday: 'Mo' },
    { weekday: '' },
    { weekday: 1 },
    { startTime: '24:00' },
    { startTime: '9' },
    { endTime: '09:60' },
    { endTime: '09:59:60' },
    { startTime: '0:30 AM' },
    { endTime: '13:00 PM' },
    { endTime: undefined },
    { activeFrom: '2027-6-1' },
    { activeFrom: '2027-02-30' },
    { activeUntil: '2027-13-01' },
    { activeFrom: '2027-07-01', activeUntil: '2027-06-01' },
    { kind: 'monthly' },
  ])('skips a schedule with %p', (over) => {
    expect(pinAt(MONDAY, weekly(over))).toBe('none');
  });
});

describe('daylight saving changes in 2027', () => {
  const sunday = (startTime: string, endTime: string) =>
    weekly({ weekday: 'Sunday', startTime, endTime });
  const windowOf = (row: { id: string }, iso: string) => {
    const result = currentPin(dir(row), at(iso));
    return result.kind === 'pin' ? [result.start, result.end] : result.kind;
  };

  it('spans the skipped hour on March 14', () => {
    expect(windowOf(sunday('01:00', '03:00'), '2027-03-14T01:30:00-05:00')).toEqual([
      at('2027-03-14T01:00:00-05:00'),
      at('2027-03-14T03:00:00-04:00'),
    ]);
  });

  it('drops a window starting at a time that does not exist', () => {
    expect(pinAt('2027-03-14T03:15:00-04:00', sunday('02:30', '04:00'))).toBe('none');
    expect(pinAt('2027-03-21T03:15:00-04:00', sunday('02:30', '04:00'))).toBe('1111');
  });

  it('drops a window ending at a time that does not exist', () => {
    const row = weekly({ weekday: 'Saturday', startTime: '23:00', endTime: '02:30' });
    expect(pinAt('2027-03-13T23:30:00-05:00', row)).toBe('none');
  });

  it('starts at the first occurrence of a repeated time on November 7', () => {
    expect(windowOf(sunday('01:30', '02:00'), '2027-11-07T01:45:00-04:00')).toEqual([
      at('2027-11-07T01:30:00-04:00'),
      at('2027-11-07T02:00:00-05:00'),
    ]);
  });

  it('ends at the last occurrence of a repeated time on November 7', () => {
    const row = weekly({ weekday: 'Saturday', startTime: '23:00', endTime: '01:30' });
    expect(windowOf(row, '2027-11-07T01:15:00-05:00')).toEqual([
      at('2027-11-06T23:00:00-04:00'),
      at('2027-11-07T01:30:00-05:00'),
    ]);
    expect(pinAt('2027-11-07T01:30:00-05:00', row)).toBe('none');
  });
});

describe('range schedules', () => {
  it('includes the start and excludes the end', () => {
    expect(pinAt('2027-06-07T08:59:59.999-04:00', range())).toBe('none');
    expect(pinAt('2027-06-07T09:00:00-04:00', range())).toBe('2222');
    expect(pinAt('2027-06-07T09:59:59.999-04:00', range())).toBe('2222');
    expect(pinAt('2027-06-07T10:00:00-04:00', range())).toBe('none');
  });

  it.each([
    { start: undefined },
    { end: 'soon' },
    { start: 0 },
    { end: at('2027-06-07T08:00:00-04:00') },
    { end: Infinity },
  ])('skips a schedule with %p', (over) => {
    expect(pinAt(MONDAY, range(over))).toBe('none');
  });
});

describe('eligibility', () => {
  it.each([
    { active: false },
    { active: 'true' },
    { active: undefined },
    { issues: ['PIN is missing or invalid.'] },
    { issues: 'broken' },
    { pin: '' },
    { pin: '11 11' },
    { pin: '11a1' },
    { pin: '1'.repeat(33) },
    { pin: ['1111'] },
    { pin: null },
  ])('skips a schedule with %p', (over) => {
    expect(pinAt(MONDAY, weekly(over))).toBe('none');
  });

  it('accepts absent issues', () => {
    expect(pinAt(MONDAY, weekly({ issues: undefined }))).toBe('1111');
  });

  it.each([
    [1111, '1111'],
    [' 1111 ', '1111'],
    ['*11#', '*11#'],
  ])('reads pin %p as %p', (pin, expected) => {
    expect(pinAt(MONDAY, weekly({ pin }))).toBe(expected);
  });
});

describe('several matches', () => {
  it('reports a conflict for different pins', () => {
    expect(currentPin(dir(weekly(), range()), at(MONDAY))).toEqual({ kind: 'conflict' });
  });

  it('picks the latest start for the same pin', () => {
    const later = weekly({ id: 'z', startTime: '09:15' });
    expect(currentPin(dir(weekly({ id: 'a' }), later), at(MONDAY))).toMatchObject({
      scheduleId: 'z',
    });
  });

  it('breaks a tie with the smallest id', () => {
    const rows = [weekly({ id: 'b' }), weekly({ id: 'a' })];
    expect(currentPin(dir(...rows), at(MONDAY))).toMatchObject({ scheduleId: 'a' });
  });
});

describe('untrusted input', () => {
  it.each([
    null,
    undefined,
    7,
    'x',
    [],
    {},
    { schedules: null },
    { schedules: 'x' },
    { schedules: [weekly()] },
    { schedules: { a: null, b: 3, c: 'x', d: [], e: {} } },
    { current: weekly() },
  ])('returns none for %p', (directory) => {
    expect(currentPin(directory, at(MONDAY))).toEqual({ kind: 'none' });
  });

  it.each([NaN, Infinity, -1e15, 1e20])('returns none when now is %p', (now) => {
    expect(currentPin(dir(weekly(), range()), now)).toEqual({ kind: 'none' });
  });

  it('ignores a stale directory.current', () => {
    const directory = { ...dir(weekly()), current: range() };
    expect(currentPin(directory, at(MONDAY))).toMatchObject({ pin: '1111' });
  });

  it('falls back to the key when a schedule has no id', () => {
    const directory = { schedules: { k1: weekly({ id: undefined }) } };
    expect(currentPin(directory, at(MONDAY))).toMatchObject({ scheduleId: 'k1' });
  });
});

describe('schedules without a kind, as older versions publish them', () => {
  const now = Date.parse('2026-12-24T17:00:00Z'); // Thursday noon at the masjid
  const row = { id: 'a', pin: '1111', active: true };

  it('reads one with a weekday as weekly', () => {
    const weekly = {
      ...row,
      weekday: 'Thursday',
      startTime: '00:00',
      endTime: '23:59',
      activeFrom: '',
      activeUntil: '',
    };
    expect(currentPin({ schedules: { a: weekly } }, now)).toMatchObject({
      kind: 'pin',
      pin: '1111',
    });
    expect(currentPin({ schedules: { a: { ...weekly, weekday: 'Friday' } } }, now)).toEqual({
      kind: 'none',
    });
  });

  it('reads one with only start and end as a range', () => {
    const range = { ...row, start: now - 1000, end: now + 1000 };
    expect(currentPin({ schedules: { a: range } }, now)).toMatchObject({ kind: 'pin' });
  });

  it('gives nothing when there is neither', () => {
    expect(currentPin({ schedules: { a: row } }, now)).toEqual({ kind: 'none' });
  });
});
