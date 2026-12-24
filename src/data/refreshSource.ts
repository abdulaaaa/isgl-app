// Asks our backend to re-read ISGL's khateeb sheet (never Masjidal) when the app is opened.
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { Platform } from 'react-native';
import { z } from 'zod';

import { MonthStringSchema } from '../../shared/schema';
import { demoScheduleEnabled } from './demoSource';
import { monthKey } from './useMonthSchedule';

export const REFRESH_MIN_INTERVAL_MS = 60_000;
export const REFRESH_TIMEOUT_MS = 8_000;

const PATH = '/api/refresh.json';
export const refreshUrl = () =>
  Platform.OS === 'web' ? PATH : `https://isgl-prayer.web.app${PATH}`;

const ReplySchema = z.object({ ok: z.literal(true), changedMonths: z.array(MonthStringSchema) });

/** Returns a throttled, never-rejecting refresh for one query client. */
export function createKhateebRefresh(
  client: QueryClient,
  { fetchImpl, now = Date.now }: { fetchImpl?: typeof fetch; now?: () => number } = {},
): () => Promise<void> {
  let lastCall = -Infinity;
  return async () => {
    if (demoScheduleEnabled() || !onlineManager.isOnline()) return;
    if (now() - lastCall < REFRESH_MIN_INTERVAL_MS) return;
    lastCall = now();
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), REFRESH_TIMEOUT_MS);
    try {
      const res = await (fetchImpl ?? fetch)(refreshUrl(), { signal: abort.signal });
      if (!res.ok) return;
      const reply = ReplySchema.safeParse(await res.json());
      if (!reply.success) return;
      for (const month of reply.data.changedMonths) {
        const queryKey = monthKey(month);
        // A first read still under way may predate the change, and invalidating would join it.
        await client.cancelQueries({ queryKey });
        void client.invalidateQueries({ queryKey });
      }
    } catch {
      // Silent: the saved times stay on screen and the next open tries again.
    } finally {
      clearTimeout(timer);
    }
  };
}
