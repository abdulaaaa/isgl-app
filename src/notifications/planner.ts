// Pure notification planner. No Date.now(): callers pass `now`.
import { DUE_TO_SCHOOL } from '../../shared/school';
import { MASJID } from '../config/masjid';
import { buildTimeline } from '../domain/countdown';
import type { PrayerEvent, ResolvedDay } from '../domain/types';
import type { SettingsData } from '../state/settings';
import { findDayChanges, headsUpFor } from './timeChanges';

/** iOS caps pending local notifications at 64; keep headroom. */
export const MAX_SCHEDULED = 60;
const KEEP_ALIVE_TITLE = 'Open ISGL to keep prayer reminders coming';

export type PlannedKind =
  'athan' | 'iqamah' | 'jumuah' | 'sunrise' | 'duha' | 'lastThird' | 'timeChange' | 'keepAlive';

export interface PlannedNotification {
  /** Stable across replans: `${eventId}:${leadMinutes}`. */
  id: string;
  fireAt: Date;
  title: string;
  body: string;
  kind: PlannedKind;
  sound: boolean;
  eventAt: Date;
}

export type ExtrasByDate = Record<string, { duha: Date | null; lastThird: Date | null }>;

export interface PlanInput {
  now: Date;
  days: ResolvedDay[];
  extras: ExtrasByDate;
  settings: SettingsData['notifications'];
}

const MINUTE_MS = 60_000;

const PRAYER_LABEL = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
} as const;

const timeFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: MASJID.timeZone,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

/** "3:03 PM" in the masjid zone (never the machine zone). */
function formatTime(at: Date): string {
  return timeFmt.format(at).replace(/\s/g, ' ');
}

function titleFor(name: string, lead: number): string {
  if (lead === 0) return name;
  return `${name} in ${lead} ${lead === 1 ? 'minute' : 'minutes'}`;
}

export function planNotifications(input: PlanInput): PlannedNotification[] {
  const { now, days, extras, settings } = input;
  if (!settings.enabled) return [];

  const duha: Record<string, Date | null> = {};
  for (const [date, x] of Object.entries(extras)) duha[date] = x.duha;
  const events: PrayerEvent[] = buildTimeline(days, { duha });
  for (const [date, x] of Object.entries(extras)) {
    if (x.lastThird) {
      events.push({
        id: `${date}:lastThird:Last third of the night`,
        kind: 'lastThird',
        label: 'Last third of the night',
        at: x.lastThird,
        localDate: date,
        source: 'calculated',
      });
    }
  }
  events.sort((a, b) => a.at.getTime() - b.at.getTime());

  const sound = settings.sound !== 'silent';
  const real: PlannedNotification[] = [];
  const seenJumuahDates = new Set<string>();
  const schoolDates = new Set(days.filter((d) => d.dhuhrForSchool).map((d) => d.date));

  for (const ev of events) {
    let lead: number | null = null;
    let name = ev.label;
    let kind: PlannedKind;

    switch (ev.kind) {
      case 'athan': {
        const cfg = ev.prayer && settings.prayers[ev.prayer];
        if (!cfg || !ev.prayer || !cfg.athan) continue;
        lead = cfg.athanLeadMinutes;
        name = `${PRAYER_LABEL[ev.prayer]} Athan`;
        kind = 'athan';
        break;
      }
      case 'iqamah': {
        const cfg = ev.prayer && settings.prayers[ev.prayer];
        if (!cfg || !ev.prayer || !cfg.iqamah) continue;
        lead = cfg.iqamahLeadMinutes;
        name = `${PRAYER_LABEL[ev.prayer]} Iqamah`;
        kind = 'iqamah';
        break;
      }
      case 'jumuah': {
        if (!settings.jumuah.enabled) continue;
        if (!settings.jumuah.perCongregation) {
          if (seenJumuahDates.has(ev.localDate)) continue;
          seenJumuahDates.add(ev.localDate);
        }
        lead = settings.jumuah.leadMinutes;
        kind = 'jumuah';
        break;
      }
      case 'sunrise':
        if (!settings.extras.sunrise) continue;
        lead = 0;
        kind = 'sunrise';
        break;
      case 'duha':
        if (!settings.extras.duha) continue;
        lead = 0;
        kind = 'duha';
        break;
      case 'lastThird':
        if (!settings.extras.lastThird) continue;
        lead = 0;
        kind = 'lastThird';
        break;
      default:
        continue;
    }

    const fireAt = new Date(ev.at.getTime() - lead * MINUTE_MS);
    if (fireAt.getTime() <= now.getTime()) continue;

    const forSchool = kind === 'iqamah' && ev.prayer === 'dhuhr' && schoolDates.has(ev.localDate);
    const why = forSchool ? ` ${DUE_TO_SCHOOL}` : '';
    // "Athan" is redundant once a lead is spoken: "Asr in 10 minutes".
    const display = kind === 'athan' && lead > 0 ? name.replace(/ Athan$/, '') : name;
    real.push({
      id: `${ev.id}:${lead}`,
      fireAt,
      title: titleFor(display, lead),
      body: `${ev.label} at ${formatTime(ev.at)}${why} · ${MASJID.shortName}`,
      kind,
      sound,
      eventAt: ev.at,
    });
  }

  // The evening before an Iqamah or Jumu'ah time moves.
  if (settings.timeChanges) {
    for (const dc of findDayChanges(days)) {
      const h = headsUpFor(dc);
      if (h.fireAt.getTime() <= now.getTime()) continue;
      real.push({
        id: `timeChange:${dc.date}`,
        fireAt: h.fireAt,
        title: h.title,
        body: h.body,
        kind: 'timeChange',
        sound,
        eventAt: h.fireAt,
      });
    }
  }

  real.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime() || (a.id < b.id ? -1 : 1));
  const planned = real.slice(0, MAX_SCHEDULED - 1);
  const last = planned[planned.length - 1];
  if (!last) return [];

  // Either the window was truncated or the cached schedule ends here: ask the user to reopen.
  planned.push({
    id: `keepAlive:${last.id}`,
    fireAt: new Date(last.fireAt.getTime() + MINUTE_MS),
    title: KEEP_ALIVE_TITLE,
    body: `Reminders after this need ${MASJID.shortName} to refresh the schedule.`,
    kind: 'keepAlive',
    sound,
    eventAt: new Date(last.fireAt.getTime() + MINUTE_MS),
  });
  return planned;
}
