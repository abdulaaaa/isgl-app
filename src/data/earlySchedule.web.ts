// The built page asks Firestore for this month and the next while the scripts are still
// downloading (scripts/preload-web.js writes that request into index.html). This hands the answer
// to the app's first read. Anything unexpected gives null, and the app asks as usual.
import { isEmulatorMode } from '../auth/emulator';

/** An answer the page asked for longer ago than this is asked for again. */
const MAX_AGE_MS = 30 * 1000;

type RestValue = Record<string, unknown>;
type RestFields = Record<string, RestValue>;

interface Early {
  project: string;
  /** Date.now() when the page asked. */
  at: number;
  /** Each a document as Firestore's REST API writes it, or null when the request failed. */
  months: Partial<Record<string, Promise<{ fields?: RestFields } | null>>>;
}

function decode(value: RestValue): unknown {
  const [kind, v] = Object.entries(value)[0] ?? [];
  switch (kind) {
    case 'stringValue':
    case 'booleanValue':
    case 'doubleValue':
      return v;
    case 'nullValue':
      return null;
    case 'integerValue':
      return Number(v);
    case 'arrayValue':
      return ((v as { values?: RestValue[] }).values ?? []).map(decode);
    case 'mapValue':
      return decodeFields((v as { fields?: RestFields }).fields ?? {});
    default:
      throw new Error(`Unexpected Firestore value: ${kind}`);
  }
}

export function decodeFields(fields: RestFields): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, decode(v)]));
}

/** The month the page asked for, unchecked, or null. Each is given out once: a re-read is new. */
export async function takeEarlyMonth(
  month: string,
  project = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  now = Date.now(),
): Promise<unknown> {
  if (isEmulatorMode()) return null; // The page asked the live database.
  const early = (globalThis as { __isglEarly?: Early }).__isglEarly;
  const answer = early?.months[month];
  if (!early || !answer) return null;
  delete early.months[month];
  if (early.project !== project || now - early.at > MAX_AGE_MS) return null;
  try {
    const doc = await answer;
    return doc?.fields ? decodeFields(doc.fields) : null;
  } catch {
    return null;
  }
}
