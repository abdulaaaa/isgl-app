import { DUE_TO_SCHOOL } from '../../../shared/school';
import { MASJID } from '../../config/masjid';
import { formatHijri, type HijriDate } from '../../domain/hijri';
import { weekdayOf } from '../../domain/time';
import { formatDateHeading, UNKNOWN_KHATEEB, type TodayRow } from './viewModel';

const SITE = 'https://isgl-prayer.web.app';

function line(row: TodayRow): string | null {
  if (row.congregations) {
    const times = row.congregations.map((c) =>
      c.khateeb === UNKNOWN_KHATEEB ? c.time : `${c.time} (${c.khateeb})`,
    );
    return `Jumu\u2019ah: ${times.join(', ')}`;
  }
  if (row.id === 'sunrise') return row.athan ? `Sunrise: ${row.athan}` : null;
  const times = [
    row.athan ? `Athan ${row.athan}` : null,
    row.iqamah ? `Iqamah ${row.iqamah}${row.note ? ` (${DUE_TO_SCHOOL})` : ''}` : null,
  ].filter(Boolean);
  return times.length > 0 ? `${row.label}: ${times.join(', ')}` : null;
}

/** A later month has only its Athan times at first, so its Jumu'ah isn't known either. */
function missing(date: string, rows: TodayRow[]): string | null {
  if (rows.some((r) => r.iqamah)) return null;
  const noJumuah = weekdayOf(date) === 5 && !rows.some((r) => r.congregations);
  return `Iqamah${noJumuah ? ' and Jumu\u2019ah' : ''} times aren\u2019t out yet`;
}

/** A day's published times as a message. Times the app works out itself are left out. */
export function dayMessage(date: string, hijri: HijriDate | null, rows: TodayRow[]): string {
  const notOut = missing(date, rows);
  return [
    `${MASJID.shortName} prayer times`,
    [formatDateHeading(date), hijri ? formatHijri(hijri) : null].filter(Boolean).join(' \u00b7 '),
    '',
    ...rows.filter((r) => !r.calculated).flatMap((r) => line(r) ?? []),
    '',
    ...(notOut ? [notOut, ''] : []),
    SITE,
  ].join('\n');
}
