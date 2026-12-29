// The screen in the building is never closed, so without this it would keep running the version of
// the site it was opened with, and slowly fill the browser's memory.
import { useEffect } from 'react';

import { localTime } from '../../../shared/services';

const HOUR_MS = 3_600_000;

/** Between 3 and 4 in the morning at the masjid, once the page has been open for most of a day. */
export const reloadDue = (openedAt: number, now: number) =>
  now - openedAt > 12 * HOUR_MS && localTime(new Date(now)).startsWith('03:');

export function useNightlyReload() {
  useEffect(() => {
    const openedAt = Date.now();
    const timer = setInterval(async () => {
      if (!reloadDue(openedAt, Date.now())) return;
      try {
        // Never leave the screen on a browser error page because the internet is down.
        const res = await fetch('/', { method: 'HEAD', cache: 'no-store' });
        if (res.ok) window.location.reload();
      } catch {
        // Tried again in ten minutes.
      }
    }, HOUR_MS / 6);
    return () => clearInterval(timer);
  }, []);
}
