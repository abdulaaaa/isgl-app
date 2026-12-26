import { z } from 'zod';

const Str = z.string();
export const RawTimingSchema = z.object({
  date: Str,
  hijri_date: Str,
  hijri_month: Str,
  salah: z.object({ fajr: Str, sunrise: Str, zuhr: Str, asr: Str, maghrib: Str, isha: Str }),
  iqamah: z.object({
    fajr: Str,
    zuhr: Str,
    asr: Str,
    maghrib: Str,
    isha: Str,
    jummah1: Str,
    jummah2: Str,
    jummah3: Str,
  }),
});
export const RawTimingsResponseSchema = z.object({
  message: Str.optional(),
  data: z.object({
    masjid: Str.optional(),
    timezone: Str.min(1),
    timings: z.array(RawTimingSchema),
  }),
});
export type RawTimingsResponse = z.infer<typeof RawTimingsResponseSchema>;

/** Never includes the API key or request headers. */
export class MasjidalError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'MasjidalError';
  }
}

export const MASJIDAL_URL = 'https://api.masjidal.com/timings';

/** Masjidal's own explanation, for the log: one short line, without the key. */
async function refusal(res: Response, apiKey: string): Promise<string> {
  try {
    const { message } = z.object({ message: Str.min(1) }).parse(await res.json());
    return `: ${message.replaceAll(apiKey, '[key]').replace(/\s+/g, ' ').slice(0, 200)}`;
  } catch {
    return '';
  }
}

export async function fetchTimings(
  range: { start: string; end: string },
  deps: { apiKey: string; fetch: typeof fetch },
): Promise<RawTimingsResponse> {
  const url = `${MASJIDAL_URL}?start_date=${range.start}&end_date=${range.end}`;
  let res: Response;
  try {
    res = await deps.fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/vnd.masjidal.com.v1+json', 'x-api-key': deps.apiKey },
    });
  } catch {
    throw new MasjidalError('Masjidal request failed (network error)');
  }
  if (res.status !== 200) {
    const reason = await refusal(res, deps.apiKey);
    throw new MasjidalError(`Masjidal responded with HTTP ${res.status}${reason}`, res.status);
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new MasjidalError('Masjidal response was not valid JSON', res.status);
  }
  const parsed = RawTimingsResponseSchema.safeParse(body);
  if (!parsed.success) throw new MasjidalError('Masjidal response failed validation', res.status);
  return parsed.data;
}
