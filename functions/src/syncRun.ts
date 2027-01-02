import { MasjidalError } from './masjidal';
import { localDate, pad, syncSchedules } from './sync';

/**
 * When Masjidal is asked, in the masjid's time zone. The first run is the night run. It is at 3 and
 * not 2 because 2 AM doesn't exist on the night the clocks go forward.
 */
export const SYNC_SCHEDULE = '0 3,7,11,14,17,20 * * *';
export const SYNC_TIME_ZONE = 'America/Indiana/Indianapolis';

export function isNightRun(now: Date): boolean {
  const hour = new Intl.DateTimeFormat('en-US', {
    timeZone: SYNC_TIME_ZONE,
    hour: 'numeric',
    hourCycle: 'h23',
  }).format(now);
  return Number(hour) < 5;
}

/** Whether daytime runs are on hold because Masjidal refused a request. */
export interface SyncPause {
  get(): Promise<boolean>;
  set(on: boolean): Promise<void>;
}

/**
 * One scheduled run. Masjidal asks for few calls and blocks those that come too often, so once it
 * refuses one, daytime runs stop until a night run works again. Returns null when it did nothing.
 */
export async function runSync({
  pause,
  ...deps
}: Omit<Parameters<typeof syncSchedules>[0], 'daytime'> & { pause: SyncPause }) {
  const daytime = !isNightRun(deps.now);
  const paused = await pause.get();
  if (daytime && paused) {
    deps.log.warn('Masjidal refused an earlier request, so this run waits for tonight');
    return null;
  }
  const { y, m } = localDate(deps.now);
  const thisMonth = `${y}-${pad(m)}`;
  const result = await syncSchedules({
    ...deps,
    daytime,
    fetchTimings: async (range) => {
      try {
        return await deps.fetchTimings(range);
      } catch (e) {
        const status = e instanceof MasjidalError ? e.status : undefined;
        // HTTP 400 for a later month most likely means it isn't published yet.
        const notOutYet = status === 400 && !range.start.startsWith(thisMonth);
        const refused = status !== undefined && status >= 400 && status < 500 && !notOutYet;
        if (refused && !paused) await pause.set(true);
        throw e;
      }
    },
  });
  if (paused) await pause.set(false);
  return result;
}
