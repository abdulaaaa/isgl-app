// The month as a page of plain HTML for paper: always Athan and Iqamah, black on white.
import { DUE_TO_SCHOOL } from '../../../shared/school';
import { MASJID } from '../../config/masjid';
import type { PrayerName } from '../../domain/types';
import {
  formatCellTime,
  hijriSpan,
  monthName,
  monthTitle,
  PRAYER_LABEL,
  weekdayName,
  type AthanKey,
  type MonthRow,
} from './table';

export const PRINT_ID = 'print-month';

const COLUMNS: readonly AthanKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

const only = `#${PRINT_ID}`;
export const PRINT_CSS = `
${only} { display: none; }
@media print {
  @page { size: portrait; margin: 10mm; }
  html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
  body > *:not(${only}) { display: none !important; }
  ${only} { display: block; color: #000; font: 10pt/1.25 Arial, Helvetica, sans-serif;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  ${only} h1 { font-size: 17pt; margin: 0; text-align: center; }
  ${only} p { margin: 1mm 0 0; text-align: center; }
  ${only} table { width: 100%; table-layout: fixed; border-collapse: collapse; margin-top: 3mm;
    font-variant-numeric: tabular-nums; }
  ${only} th, ${only} td { border: 0.2mm solid #999; padding: 0.9mm 0; text-align: center; }
  ${only} th { font-size: 9pt; }
  ${only} tr { break-inside: avoid; }
  ${only} .iqamah { font-weight: bold; }
  ${only} .jumuah { font-size: 8.5pt; }
  ${only} .friday td { background: #e8e8e8; }
}`;

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const jumuahTimes = (row: MonthRow, between: string) =>
  row.jumuah.map((j) => formatCellTime(j.time)).join(between);

/** What a Friday's Dhuhr Iqamah holds, with the times when every Friday has the same ones. */
function jumuahLine(rows: MonthRow[]): string | null {
  const times = new Set(
    rows.filter((r) => r.jumuah.length > 0).map((r) => jumuahTimes(r, ' and ')),
  );
  if (times.size === 0) return null;
  return times.size === 1
    ? `Fridays: Jumu\u2019ah at ${[...times][0]}`
    : 'Fridays show the Jumu\u2019ah times under Dhuhr';
}

/** Every Athan column is as wide as the next, and so is every Iqamah column. */
function columnWidths(hasIqamah: boolean): string {
  const widths = hasIqamah
    ? [8, 6, ...COLUMNS.flatMap((c) => (c === 'sunrise' ? [6.8] : [6.8, 9]))]
    : [10, 8, ...COLUMNS.map(() => 13)];
  const total = widths.reduce((sum, w) => sum + w, 0);
  const cols = widths.map((w) => `<col style="width:${((w / total) * 100).toFixed(2)}%">`);
  return `<colgroup>${cols.join('')}</colgroup>`;
}

export function printSheet(month: string, rows: MonthRow[], today: string): string {
  const hasIqamah = rows.some((r) => Object.values(r.iqamah).some((t) => t !== null));
  const split = (key: AthanKey): key is PrayerName => hasIqamah && key !== 'sunrise';

  const names = COLUMNS.map((c) =>
    split(c)
      ? `<th colspan="2">${PRAYER_LABEL[c]}</th>`
      : `<th${hasIqamah ? ' rowspan="2"' : ''}>${PRAYER_LABEL[c]}</th>`,
  ).join('');
  const kinds = COLUMNS.filter(split)
    .map(() => '<th>Athan</th><th>Iqamah</th>')
    .join('');
  const span = hasIqamah ? ' rowspan="2"' : '';
  const head =
    `<tr><th${span}>Date</th><th${span}>Hijri</th>${names}</tr>` +
    (hasIqamah ? `<tr>${kinds}</tr>` : '');

  const body = rows
    .map((r) => {
      const cells = COLUMNS.map((c) => {
        const athan = `<td>${escape(formatCellTime(r.athan[c]))}</td>`;
        if (!split(c)) return athan;
        if (c === 'dhuhr' && r.jumuah.length > 0) {
          return `${athan}<td class="iqamah jumuah">${escape(jumuahTimes(r, ' / '))}</td>`;
        }
        const mark = c === 'dhuhr' && r.dhuhrForSchool ? '*' : '';
        return `${athan}<td class="iqamah">${escape(formatCellTime(r.iqamah[c]))}${mark}</td>`;
      }).join('');
      const day = `${weekdayName(r.date).slice(0, 3)} ${r.dayOfMonth}`;
      return `<tr${r.isFriday ? ' class="friday"' : ''}><td>${day}</td><td>${r.hijri.day}</td>${cells}</tr>`;
    })
    .join('');

  const notes = [
    jumuahLine(rows),
    hasIqamah ? null : 'Iqamah times for this month aren\u2019t out yet',
    rows.some((r) => r.dhuhrForSchool) ? `* Dhuhr iqamah ${DUE_TO_SCHOOL}` : null,
    'Fajr and sunrise are am, the rest pm.',
    `Printed ${monthName(today)} ${Number(today.slice(8))}, ${today.slice(0, 4)}. Times can change: see isgl-prayer.web.app`,
  ].filter((n): n is string => n !== null);

  return (
    `<h1>${escape(`${MASJID.shortName} prayer times, ${monthTitle(month)}`)}</h1>` +
    `<p>${escape(hijriSpan(rows))}</p>` +
    `<table>${columnWidths(hasIqamah)}<thead>${head}</thead><tbody>${body}</tbody></table>` +
    notes.map((n) => `<p>${escape(n)}</p>`).join('')
  );
}
