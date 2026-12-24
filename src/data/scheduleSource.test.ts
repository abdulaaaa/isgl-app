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
