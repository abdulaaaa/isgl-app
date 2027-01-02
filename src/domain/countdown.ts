// Pure countdown engine. No Date.now(): callers pass `now`.
import type { PrayerEvent, PrayerName, ResolvedDay } from './types';

const PRAYER_LABEL: Record<PrayerName, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

const ATHAN_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

export function buildTimeline(
  days: ResolvedDay[],
  opts: { duha?: Record<string, Date | null> } = {},
): PrayerEvent[] {
  const events: PrayerEvent[] = [];
  for (const day of days) {
    const push = (
      kind: PrayerEvent['kind'],
      at: Date | null | undefined,
      label: string,
      prayer?: PrayerName,
      source: PrayerEvent['source'] = 'masjid',
    ) => {
      if (!at) return;
      const ev: PrayerEvent = {
        id: `${day.date}:${kind}:${prayer ?? label}`,
        kind,
        label,
        at,
        localDate: day.date,
        source,
      };
      if (prayer) ev.prayer = prayer;
      events.push(ev);
    };
    const hasJumuah = day.isFriday && day.jumuah.length > 0;

    for (const p of ATHAN_PRAYERS) {
      push('athan', day.athan[p], `${PRAYER_LABEL[p]} Athan`, p);
      if (p === 'dhuhr' && hasJumuah) {
        // No Dhuhr iqamah on Friday: the Jumu'ah congregations replace it.
      } else {
        push('iqamah', day.iqamah[p], `${PRAYER_LABEL[p]} Iqamah`, p);
      }
      if (p === 'fajr') {
        push('sunrise', day.athan.sunrise, 'Sunrise');
        push('duha', opts.duha?.[day.date], 'Duha', undefined, 'calculated');
      }
    }
    if (day.isFriday) {
      for (const j of day.jumuah) push('jumuah', j.at, j.label);
    }
  }
  return events.sort((a, b) => a.at.getTime() - b.at.getTime());
}

export type PeriodKind =
  'night' | 'fajr' | 'sunrise' | 'duha' | 'dhuhr' | 'jumuah' | 'asr' | 'maghrib' | 'isha';

export interface CountdownState {
  now: Date;
  period: { kind: PeriodKind; label: string; startedAt: Date } | null;
  /** The next athan, iqamah or Jumu'ah. Nobody waits for sunrise or Duha, so they don't count. */
  next: PrayerEvent | null;
  remainingMs: number | null;
  phase: 'toAthan' | 'toIqamah' | 'toJumuah' | null;
  upcomingPrayer: PrayerName | 'jumuah' | null;
}

function periodOf(
  ev: PrayerEvent,
  jumuahDates: Set<string>,
): { kind: PeriodKind; label: string } | null {
  if (ev.kind === 'sunrise') return { kind: 'sunrise', label: 'Sunrise' };
  if (ev.kind === 'duha') return { kind: 'duha', label: 'Duha' };
  // A congregation starts the Jumu'ah period (in winter ISGL's 1st Jumu'ah precedes Dhuhr athan).
  if (ev.kind === 'jumuah') return { kind: 'jumuah', label: "Jumu'ah" };
  if (ev.kind !== 'athan' || !ev.prayer) return null;
  if (ev.prayer === 'dhuhr' && jumuahDates.has(ev.localDate)) {
    return { kind: 'jumuah', label: "Jumu'ah" };
  }
  return { kind: ev.prayer, label: PRAYER_LABEL[ev.prayer] };
}

const isPrayer = (ev: PrayerEvent) => ev.kind !== 'sunrise' && ev.kind !== 'duha';

export function getCountdownState(now: Date, timeline: PrayerEvent[]): CountdownState {
  const t = now.getTime();
  const jumuahDates = new Set(timeline.filter((e) => e.kind === 'jumuah').map((e) => e.localDate));

  let period: CountdownState['period'] = null;
  let next: PrayerEvent | null = null;
  for (const ev of timeline) {
    if (ev.at.getTime() > t) {
      if (isPrayer(ev) && (!next || ev.at.getTime() < next.at.getTime())) next = ev;
      continue;
    }
    const p = periodOf(ev, jumuahDates);
    // Later congregations / Dhuhr athan on the same Friday continue the period, not restart it.
    const continuesJumuah = p?.kind === 'jumuah' && period?.kind === 'jumuah';
    if (p && !continuesJumuah && (!period || ev.at.getTime() >= period.startedAt.getTime())) {
      period = { ...p, startedAt: ev.at };
    }
  }

  let phase: CountdownState['phase'] = null;
  let upcomingPrayer: CountdownState['upcomingPrayer'] = null;
  if (next) {
    switch (next.kind) {
      case 'athan':
        phase = 'toAthan';
        upcomingPrayer = next.prayer ?? null;
        break;
      case 'iqamah':
        phase = 'toIqamah';
        upcomingPrayer = next.prayer ?? null;
        break;
      case 'jumuah':
        phase = 'toJumuah';
        upcomingPrayer = 'jumuah';
        break;
      default:
        break;
    }
  }

  return {
    now,
    period,
    next,
    remainingMs: next ? Math.max(0, next.at.getTime() - t) : null,
    phase,
    upcomingPrayer,
  };
}

/**
 * Time left to the second, and in words for screen readers. A started second counts, so it only
 * reads zero when the time has come. The words keep to whole minutes until the last one, so that
 * they don't change every second.
 */
export function formatRemaining(ms: number): { text: string; a11y: string } {
  const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const two = (n: number) => String(n).padStart(2, '0');
  const total = Math.ceil(Math.max(0, ms) / 1000);
  if (total < 60) return { text: `${total}s`, a11y: unit(total, 'second') };

  const h = Math.floor(total / 3600);
  const m = Math.floor(total / 60) % 60;
  const s = two(total % 60);
  const text = h > 0 ? `${h}h ${two(m)}m ${s}s` : `${m}m ${s}s`;

  const minutes = Math.ceil(total / 60);
  const parts: string[] = [];
  if (minutes >= 60) parts.push(unit(Math.floor(minutes / 60), 'hour'));
  if (minutes % 60 > 0) parts.push(unit(minutes % 60, 'minute'));
  return { text, a11y: parts.join(', ') };
}
