import { MonthStringSchema } from '../../shared/schema';
import { addMonths } from '../../src/domain/time';
import { msaEventsUrl, publicMsaRows } from '../../src/data/msaEventsSource';

export interface MsaEventsReply {
  status: number;
  cacheControl: string;
  body: unknown;
}

/**
 * Purdue MSA events for the web app. BoilerLink sends no CORS headers, so a browser cannot read
 * it directly; Firebase Hosting serves this from the app's own address instead. The caller picks
 * only the month: the BoilerLink address and the organization are fixed.
 */
export async function msaEventsReply(
  month: unknown,
  fetchFn: (url: string, init?: RequestInit) => Promise<Response>,
  onError: (message: string) => void = () => undefined,
  now: Date = new Date(),
): Promise<MsaEventsReply> {
  const parsed = MonthStringSchema.safeParse(month);
  if (!parsed.success) {
    return { status: 400, cacheControl: 'no-store', body: { error: 'month must be YYYY-MM' } };
  }
  // Nothing is listed so far away, and asking month after month would only load BoilerLink.
  const thisMonth = now.toISOString().slice(0, 7);
  if (parsed.data < addMonths(thisMonth, -24) || parsed.data > addMonths(thisMonth, 12)) {
    return { status: 200, cacheControl: 'public, max-age=86400', body: { value: [] } };
  }
  try {
    const res = await fetchFn(msaEventsUrl(parsed.data), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`BoilerLink responded ${res.status}`);
    return {
      status: 200,
      // Hosting's CDN keeps each month for five minutes, so BoilerLink sees few requests.
      cacheControl: 'public, max-age=60, s-maxage=300',
      body: { value: publicMsaRows(await res.json()) },
    };
  } catch (e) {
    onError((e as Error).message);
    return { status: 502, cacheControl: 'no-store', body: { error: 'BoilerLink unavailable' } };
  }
}
