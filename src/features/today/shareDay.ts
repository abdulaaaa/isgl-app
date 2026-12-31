import { MASJID } from '../../config/masjid';
import { formatHijri, type HijriDate } from '../../domain/hijri';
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
    row.iqamah ? `Iqamah ${row.iqamah}` : null,
  ].filter(Boolean);
  return times.length > 0 ? `${row.label}: ${times.join(', ')}` : null;
}

/** A day's published times as a message. Times the app works out itself are left out. */
export function dayMessage(date: string, hijri: HijriDate | null, rows: TodayRow[]): string {
  return [
    `${MASJID.shortName} prayer times`,
    [formatDateHeading(date), hijri ? formatHijri(hijri) : null].filter(Boolean).join(' \u00b7 '),
    '',
    ...rows.filter((r) => !r.calculated).flatMap((r) => line(r) ?? []),
    '',
    SITE,
  ].join('\n');
}
