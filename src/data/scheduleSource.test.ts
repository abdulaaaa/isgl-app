import { getDoc } from 'firebase/firestore/lite';

import { makeMonth } from './testUtils';
import { firestoreScheduleSource, ScheduleValidationError } from './scheduleSource';

jest.mock('firebase/firestore/lite', () => ({
  doc: jest.fn((_db, ...p) => p.join('/')),
  getDoc: jest.fn(),
}));

const snap = (data: unknown) => ({ exists: () => data !== undefined, data: () => data });
const src = firestoreScheduleSource({} as never);

it('returns a validated month, null when absent, throws on invalid', async () => {
  const good = makeMonth('2026-12', [1]);
  (getDoc as jest.Mock).mockResolvedValueOnce(snap(good));
  await expect(src.getMonth('2026-12')).resolves.toEqual(good);
  (getDoc as jest.Mock).mockResolvedValueOnce(snap(undefined));
  await expect(src.getMonth('2027-01')).resolves.toBeNull();
  (getDoc as jest.Mock).mockResolvedValueOnce(snap({ ...good, hash: '' }));
  await expect(src.getMonth('2026-12')).rejects.toBeInstanceOf(ScheduleValidationError);
  (getDoc as jest.Mock).mockResolvedValueOnce(snap(good));
  await expect(src.getMonth('2027-01')).rejects.toBeInstanceOf(ScheduleValidationError);
});

it('validates sync meta', async () => {
  (getDoc as jest.Mock).mockResolvedValueOnce(snap({ lastSyncedAt: 'nope' }));
  await expect(src.getSyncMeta()).rejects.toBeInstanceOf(ScheduleValidationError);
});

describe('with a month the page already asked for', () => {
  const good = makeMonth('2026-12', [1]);
  beforeEach(() => (getDoc as jest.Mock).mockReset());

  it('uses it instead of asking again', async () => {
    const early = firestoreScheduleSource({} as never, async () => good);
    await expect(early.getMonth('2026-12')).resolves.toEqual(good);
    expect(getDoc).not.toHaveBeenCalled();
  });
  it('asks Firestore when it is missing or fails the checks', async () => {
    for (const bad of [null, { ...good, hash: '' }, makeMonth('2027-01', [1])]) {
      (getDoc as jest.Mock).mockResolvedValueOnce(snap(good));
      const early = firestoreScheduleSource({} as never, async () => bad);
      await expect(early.getMonth('2026-12')).resolves.toEqual(good);
    }
    expect(getDoc).toHaveBeenCalledTimes(3);
  });
});
