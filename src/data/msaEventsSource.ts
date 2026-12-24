import { z } from 'zod';

import { MASJID } from '../config/masjid';
import { addMonths, localDateOf, wallTimeToInstant } from '../domain/time';

/**
 * Purdue Muslim Student Association events, read live from BoilerLink (Campus Labs Engage),
 * the same public, no-login search the BoilerLink events page itself uses. Nothing about the
 * user is sent. BoilerLink sends no CORS headers, so this works in the iOS and Android apps but
 * not in a web browser; the calendar then links to the page instead.
 */
export const MSA = {
  name: 'Purdue MSA',
  organizationId: 24456,
  pageUrl: 'https://boilerlink.purdue.edu/organization/msa/events',
} as const;

const BASE = 'https://boilerlink.purdue.edu';

export interface MsaEvent {
  id: string;
  name: string;
  /** ISO instants. */
  start: string;
  end: string;
  /** Local (masjid time zone) dates the event touches, YYYY-MM-DD. */
  startDate: string;
  endDate: string;
  location: string | null;
  url: string;
}

/** Not persisted: shouldPersistQuery only keeps 'schedule' / 'syncMeta' heads. */
export const msaEventsQueryKey = (month: string) => ['msaEvents', month] as const;

/** Search URL for approved MSA events that overlap a local month (YYYY-MM). */
export function msaEventsUrl(month: string): string {
  const tz = MASJID.timeZone;
  const from = wallTimeToInstant(`${month}-01`, '00:00', tz);
  const to = wallTimeToInstant(`${addMonths(month, 1)}-01`, '00:00', tz);
  const q = new URLSearchParams({
    endsAfter: from.toISOString(),
    startsBefore: to.toISOString(),
    orderByField: 'startsOn',
    orderByDirection: 'ascending',
    status: 'Approved',
    take: '100',
    'organizationIds[0]': String(MSA.organizationId),
  });
  return `${BASE}/api/discovery/event/search?${q.toString()}`;
}

const RowSchema = z.object({
  id: z.union([z.number(), z.string()]),
  name: z.string().min(1),
  startsOn: z.string().min(1),
  endsOn: z.string().min(1),
  location: z.string().nullish(),
  visibility: z.string().nullish(),
});

const ResponseSchema = z.object({ value: z.array(z.unknown()) });

export function parseMsaEvents(json: unknown): MsaEvent[] {
  const { value } = ResponseSchema.parse(json);
  const tz = MASJID.timeZone;
  const out: MsaEvent[] = [];
  for (const item of value) {
    const r = RowSchema.safeParse(item);
    if (!r.success) continue;
    const row = r.data;
    // Only events BoilerLink explicitly marks public; anything unlabelled stays out.
    if (row.visibility !== 'Public') continue;
    const start = new Date(row.startsOn);
    const end = new Date(row.endsOn);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) continue;
    // An event ending exactly at midnight belongs to the day before.
    const lastMoment = new Date(Math.max(start.getTime(), end.getTime() - 60_000));
    out.push({
      id: String(row.id),
      name: row.name.trim(),
      start: start.toISOString(),
      end: end.toISOString(),
      startDate: localDateOf(start, tz),
      endDate: localDateOf(lastMoment, tz),
      location: row.location?.trim() || null,
      url: `${BASE}/event/${row.id}`,
    });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

export async function fetchMsaEvents(month: string, signal?: AbortSignal): Promise<MsaEvent[]> {
  const res = await fetch(msaEventsUrl(month), { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`BoilerLink responded ${res.status}`);
  return parseMsaEvents(await res.json());
}
