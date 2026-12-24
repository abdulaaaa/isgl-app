/**
 * The White Days (Ayyam al-Bid): the 13th, 14th and 15th of each Hijri month, when voluntary
 * fasting is recommended. Ramadan is left out (the whole month is fasted), and so is
 * 13 Dhul-Hijjah, a day of Tashreeq, when fasting is not done.
 */
export function isWhiteDay(h: { day: number; month: number }): boolean {
  if (h.month === 9) return false;
  if (h.month === 12 && h.day === 13) return false;
  return h.day >= 13 && h.day <= 15;
}

export interface DateRange {
  start: string;
  end: string;
}

/** Group a run of consecutive dates (in order) into ranges of white days. */
export function whiteDayRanges(
  days: readonly { date: string; hijri: { day: number; month: number } }[],
): DateRange[] {
  const out: DateRange[] = [];
  let open: DateRange | null = null;
  for (const d of days) {
    if (isWhiteDay(d.hijri)) {
      if (open) open.end = d.date;
      else open = { start: d.date, end: d.date };
    } else if (open) {
      out.push(open);
      open = null;
    }
  }
  if (open) out.push(open);
  return out;
}
