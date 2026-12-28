import { makeMonth } from './testUtils';
import { isEmulatorMode } from '../auth/emulator';
import { decodeFields, takeEarlyMonth } from './earlySchedule.web';

jest.mock('../auth/emulator', () => ({ isEmulatorMode: jest.fn(() => false) }));

/** Writes a value the way Firestore's REST API does. */
function encode(v: unknown): object {
  if (v === null) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return { integerValue: String(v) };
  // Firestore leaves `values` and `fields` out when they are empty.
  if (Array.isArray(v)) return { arrayValue: v.length ? { values: v.map(encode) } : {} };
  const fields = Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, encode(x)]));
  return { mapValue: Object.keys(fields).length ? { fields } : {} };
}
type Fields = Parameters<typeof decodeFields>[0];
const fieldsOf = (v: unknown) => (encode(v) as { mapValue: { fields: Fields } }).mapValue.fields;

const month = { ...makeMonth('2026-12', [1, 2]) };
month.days[0]!.jumuah = [];
month.days[1]!.athan.fajr = null as never;

const early = (over: object = {}) => {
  (globalThis as { __isglEarly?: unknown }).__isglEarly = {
    project: 'p1',
    at: 1000,
    months: { '2026-12': Promise.resolve({ fields: fieldsOf(month) }) },
    ...over,
  };
};
afterEach(() => {
  delete (globalThis as { __isglEarly?: unknown }).__isglEarly;
});

describe('decodeFields', () => {
  it('turns a REST document back into the same month', () => {
    expect(decodeFields(fieldsOf(month))).toEqual(month);
  });
  it('reads decimals and refuses kinds it does not know', () => {
    expect(decodeFields({ a: { doubleValue: 1.5 } })).toEqual({ a: 1.5 });
    expect(() => decodeFields({ a: { bytesValue: 'x' } })).toThrow();
  });
});

describe('takeEarlyMonth', () => {
  it('gives the month the page asked for, once', async () => {
    early();
    await expect(takeEarlyMonth('2026-12', 'p1', 2000)).resolves.toEqual(month);
    await expect(takeEarlyMonth('2026-12', 'p1', 2000)).resolves.toBeNull();
  });
  it('is null without one, for another month, or for another project', async () => {
    await expect(takeEarlyMonth('2026-12', 'p1', 2000)).resolves.toBeNull();
    early();
    await expect(takeEarlyMonth('2027-01', 'p1', 2000)).resolves.toBeNull();
    await expect(takeEarlyMonth('2026-12', 'p2', 2000)).resolves.toBeNull();
  });
  it('is null when the app reads the local emulator, since the page asked the live database', async () => {
    early();
    (isEmulatorMode as jest.Mock).mockReturnValueOnce(true);
    await expect(takeEarlyMonth('2026-12', 'p1', 2000)).resolves.toBeNull();
  });
  it('is null when it is too old to count as a fresh read', async () => {
    early();
    await expect(takeEarlyMonth('2026-12', 'p1', 1000 + 30_001)).resolves.toBeNull();
  });
  it('is null when the request failed or the answer is unreadable', async () => {
    early({ months: { '2026-12': Promise.resolve(null) } });
    await expect(takeEarlyMonth('2026-12', 'p1', 2000)).resolves.toBeNull();
    early({ months: { '2026-12': Promise.reject(new Error('offline')) } });
    await expect(takeEarlyMonth('2026-12', 'p1', 2000)).resolves.toBeNull();
    early({ months: { '2026-12': Promise.resolve({ fields: { a: { bytesValue: '' } } }) } });
    await expect(takeEarlyMonth('2026-12', 'p1', 2000)).resolves.toBeNull();
  });
});
