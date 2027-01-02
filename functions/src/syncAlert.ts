import { normaliseEmail } from '../../shared/fobs';
import type { QueuedEmail } from './fobs/email';
import { portalManager } from './fobs/roles';
import type { NotifyDeps } from './services/notify';
import { localDate, pad } from './sync';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** The same trouble is mentioned again after this long, not every time. */
const QUIET = 3 * DAY;

type Trouble = 'failed' | 'days' | 'fridays';

const TEXT: Record<Trouble, { subject: string; lines: string[] }> = {
  failed: {
    subject: 'Prayer times are not updating in the ISGL app',
    lines: [
      'The app could not get new prayer times from Masjidal. It keeps showing the times it already has, so please check that they are still right.',
      'If this goes on, the person who looks after the app should check the Masjidal key and the function log.',
    ],
  },
  days: {
    subject: 'Some prayer times from Masjidal look wrong',
    lines: [
      'The app did not use the days below, because their times were missing or out of order. Where it already had times for them, it keeps those. Please correct them in Masjidal.',
    ],
  },
  fridays: {
    subject: 'Check the dates in the khutbah sheet',
    lines: [
      'These rows in the khutbah sheet are not on a Friday, so the app does not show them. Please check the dates.',
    ],
  },
};

/** Every lead: those on the app's own list, and the portal's Super Admins unless it names them. */
async function leads(deps: NotifyDeps): Promise<string[]> {
  const [listed, portal] = await Promise.all([deps.store.allManagers(), deps.allPortalAccess()]);
  const emails = new Set<string>();
  for (const access of typeof portal === 'object' && portal !== null ? Object.values(portal) : []) {
    const m = portalManager(access);
    if (m?.email && m.role === 'lead') emails.add(m.email);
  }
  for (const m of listed) {
    const email = normaliseEmail(m.email);
    if (m.active && m.role === 'lead') emails.add(email);
    else emails.delete(email);
  }
  return [...emails];
}

/** Tells the leads what is wrong, at most once every few days for each kind of trouble. */
export async function alertLeads(deps: NotifyDeps, trouble: Trouble, details: string[] = []) {
  try {
    const now = deps.now();
    const key = `sync-${trouble}`;
    const due = await deps.store.run(async (tx) => {
      const last = await tx.limit(key);
      if (last?.at !== undefined && now - last.at < QUIET - HOUR) return false;
      tx.putLimit(key, { count: 1, at: now, expiresAt: now + QUIET });
      return true;
    });
    if (!due) return;
    const { subject, lines } = TEXT[trouble];
    const body = [
      'Assalamu alaikum,',
      '',
      ...lines,
      ...(details.length > 0 ? ['', ...details.slice(0, 40)] : []),
      '',
      'Islamic Society of Greater Lafayette',
    ].join('\n');
    const email = (to: string): QueuedEmail => ({ to, subject, body, createdAt: now });
    await Promise.all((await leads(deps)).map((to) => deps.pushEmail(email(to))));
  } catch {
    deps.warn('sync alert failed');
  }
}

/**
 * Asked after a failed night run. One bad night is normal: every other night in the last week of a month, and one night in each
 * week before it, asks for a month that Masjidal may not have yet. Two in a row are not, and nor is a month about to start without times.
 */
export function worthAlerting(now: Date, lastSyncedAt: string | null): boolean {
  if (lastSyncedAt === null || now.getTime() - Date.parse(lastSyncedAt) > 28 * HOUR) return true;
  const soon = localDate(new Date(now.getTime() + 3 * DAY));
  return soon.m !== localDate(now).m;
}

/** The dates that fall within the next two months, as the sheet's readers would write them. */
export function upcoming(dates: string[], now: Date): string[] {
  const { y, m, d } = localDate(now);
  const today = `${y}-${pad(m)}-${pad(d)}`;
  const end = new Date(Date.parse(`${today}T12:00:00Z`) + 60 * DAY).toISOString().slice(0, 10);
  const fmt = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' });
  return [...new Set(dates)]
    .filter((date) => date >= today && date <= end)
    .sort()
    .map((date) => fmt.format(new Date(`${date}T12:00:00Z`)));
}
