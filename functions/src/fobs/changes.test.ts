import type { Fob, FobRequest } from '../../../shared/fobs';
import { changeFobStatus, changeRequest } from './changes';

const r: FobRequest = {
  id: 'r1',
  uid: 'u1',
  kind: 'permanent',
  status: 'active',
  name: 'Amina Example',
  email: 'amina@example.com',
  phone: '7655550101',
  reason: 'new',
  note: 'hello',
  visitStart: null,
  visitEnd: null,
  partySize: null,
  purpose: null,
  message: null,
  fobKey: '42',
  numberMissing: false,
  isTest: false,
  source: 'portal',
  portalId: 'P1',
  appManaged: false,
  createdAt: 1,
  updatedAt: 1,
};
const f: Fob = {
  number: '0042',
  status: 'active',
  uid: 'u1',
  holderName: r.name,
  holderEmail: r.email,
  holderPhone: r.phone,
  requestId: 'r1',
  otherRequestIds: [],
  issuedAt: 5,
  expiresAt: null,
  doorUpdate: { state: 'none', by: null, at: null },
  updatedAt: 1,
};

it('marks a changed request as managed by the app', () => {
  expect(changeRequest(r, { status: 'lost' }, 9)).toEqual({
    ...r,
    status: 'lost',
    appManaged: true,
    updatedAt: 9,
  });
});

it.each([
  ['lost', 'needed'],
  ['revoked', 'needed'],
  ['returned', 'none'],
  ['active', 'none'],
] as const)('%s leaves the door update %s', (status, state) => {
  const done = { ...f, doorUpdate: { state: 'done' as const, by: 'A', at: 3 } };
  expect(changeFobStatus(done, status, r, 9).doorUpdate).toEqual({ state, by: null, at: null });
});

it('sets the issue date once', () => {
  expect(changeFobStatus({ ...f, issuedAt: null }, 'active', r, 9).issuedAt).toBe(9);
  expect(changeFobStatus(f, 'active', r, 9).issuedAt).toBe(5);
});

it("keeps a deleted member's details while they hold the fob, and clears them when it ends", () => {
  const gone = { ...r, accountDeleted: true as const };
  expect(changeRequest(gone, { status: 'active' }, 9).name).toBe(r.name);
  expect(JSON.stringify(changeRequest(gone, { status: 'returned' }, 9))).not.toMatch(/amina|7655/i);
  expect(JSON.stringify(changeFobStatus(f, 'lost', gone, 9))).not.toMatch(/amina|7655/i);
});
