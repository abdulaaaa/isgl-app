// The current visitor door PIN, worked out from schedules kept by another
// system. The rules here mirror that system's own, so both always agree.

export type PinResult =
  | { kind: 'pin'; pin: string; start: number; end: number; scheduleId: string }
  | { kind: 'none' }
  | { kind: 'conflict' };

type Window = { start: number; end: number };
type Match = Window & { pin: string; scheduleId: string };
type Row = Record<string, unknown>;

const ZONE = 'America/Indiana/Indianapolis';
const DAY = 86_400_000;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
// Far beyond any real clock, and well inside what the date functions can format.
const MAX_NOW = 1e14;

const wallClock = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** Masjid-local wall time of an instant, as 'YYYY-MM-DDTHH:mm:ss'. */
function localTime(ms: number): string {
  const parts = Object.fromEntries(wallClock.formatToParts(ms).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}

/**
 * The instant showing this wall time. A repeated time means its first occurrence
 * for a start and its last for an end; a skipped time is NaN.
 */
function instantOf(wall: string, edge: 'start' | 'end'): number {
  const asUtc = Date.parse(`${wall}Z`);
  // The offsets in force a day either side cover both sides of a DST change.
  const matches = [-DAY, 0, DAY]
    .map((delta) => asUtc - (Date.parse(`${localTime(asUtc + delta)}Z`) - (asUtc + delta)))
    .filter((at) => localTime(at) === wall)
    .sort((a, b) => a - b);
  return (edge === 'start' ? matches[0] : matches[matches.length - 1]) ?? NaN;
}

const text = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';

const isObject = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Seconds after midnight for 'HH:mm', 'HH:mm:ss' or '9:30 PM', else null. */
function secondsOfDay(value: unknown): number | null {
  const match = text(value).match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!match) return null;
  const [, h, m, s = '0', half] = match;
  let hours = Number(h);
  const minutes = Number(m);
  const seconds = Number(s);
  if (minutes > 59 || seconds > 59 || hours > (half ? 12 : 23) || (half && hours < 1)) return null;
  if (half) hours = (hours % 12) + (half.toUpperCase() === 'PM' ? 12 : 0);
  return hours * 3600 + minutes * 60 + seconds;
}

/** An activation date: '' when unset, null when invalid. */
function activationDate(value: unknown): string | null {
  if (value === undefined || value === null) return '';
  const date = text(value);
  if (!date) return typeof value === 'string' ? '' : null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const noon = new Date(`${date}T12:00:00Z`);
  return !Number.isNaN(noon.getTime()) && noon.toISOString().startsWith(date) ? date : null;
}

function rangeWindow(row: Row, now: number): Window | null {
  if (!row.start || !row.end) return null;
  const start = Number(row.start);
  const end = Number(row.end);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return now >= start && now < end ? { start, end } : null;
}

function weeklyWindow(row: Row, now: number): Window | null {
  const name = text(row.weekday).toLowerCase();
  const weekday = DAYS.findIndex((day) => day === name || day.slice(0, 3) === name);
  const startAt = secondsOfDay(row.startTime);
  const endAt = secondsOfDay(row.endTime);
  const from = activationDate(row.activeFrom);
  const until = activationDate(row.activeUntil);
  if (weekday < 0 || startAt === null || endAt === null) return null;
  if (from === null || until === null || (from && until && until < from)) return null;

  const today = Date.parse(`${localTime(now).slice(0, 10)}T00:00:00Z`);
  const wall = (midnight: number, seconds: number) =>
    new Date(midnight + seconds * 1000).toISOString().slice(0, 19);

  // An overnight window that began yesterday may still be open.
  for (const day of [today, today - DAY]) {
    const date = wall(day, 0).slice(0, 10);
    if (new Date(day).getUTCDay() !== weekday) continue;
    if ((from && date < from) || (until && date > until)) continue;
    const start = instantOf(wall(day, startAt), 'start');
    const end = instantOf(wall(endAt <= startAt ? day + DAY : day, endAt), 'end');
    // Comparisons with NaN are false, so a skipped wall time never matches.
    if (now >= start && now < end) return { start, end };
  }
  return null;
}

/** Older versions of the other system publish no `kind`: a weekday then means a weekly schedule. */
function kindOf(row: Row): unknown {
  if (row.kind !== undefined && row.kind !== null && row.kind !== '') return row.kind;
  return text(row.weekday) ? 'weekly' : 'range';
}

function matchOf(key: string, row: unknown, now: number): Match | null {
  if (!isObject(row) || row.active !== true) return null;
  const { issues } = row;
  if (issues !== undefined && issues !== null && !(Array.isArray(issues) && !issues.length)) {
    return null;
  }
  const pin = text(row.pin);
  if (!/^[0-9*#]{1,32}$/.test(pin)) return null;
  const kind = kindOf(row);
  const window =
    kind === 'range' ? rangeWindow(row, now) : kind === 'weekly' ? weeklyWindow(row, now) : null;
  return window && { ...window, pin, scheduleId: text(row.id) || key };
}

/** `directory` is untrusted JSON. Its `current` field may be stale, so it is ignored. */
export function currentPin(directory: unknown, now: number): PinResult {
  if (!(now >= 0 && now <= MAX_NOW)) return { kind: 'none' };
  if (!isObject(directory) || !isObject(directory.schedules)) return { kind: 'none' };

  const matches = Object.entries(directory.schedules)
    .map(([key, row]) => matchOf(key, row, now))
    .filter((match) => match !== null);
  if (new Set(matches.map((match) => match.pin)).size > 1) return { kind: 'conflict' };

  const [best] = matches.sort(
    (a, b) => b.start - a.start || a.scheduleId.localeCompare(b.scheduleId),
  );
  if (!best) return { kind: 'none' };
  const { pin, start, end, scheduleId } = best;
  return { kind: 'pin', pin, start, end, scheduleId };
}
