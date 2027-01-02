import type { MonthRow } from './table';

/** Only the website prints; see PrintButton.web.tsx. */
export function PrintButton(_: { month: string; rows: MonthRow[]; today: string }) {
  return null;
}
