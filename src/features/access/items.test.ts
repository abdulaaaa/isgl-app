import { actionsFor, dateWords, rangeWords, splitRequests } from './items';
import { req, visit } from './testUtils.testutil';

const at = (n: number) => ({ createdAt: n });
const ids = (list: { id: string }[]) => list.map((r) => r.id);

it('writes dates in words', () => {
  expect(dateWords('2027-01-04')).toBe('Monday, Jan 4');
  expect(dateWords('2027-01-04', true)).toBe('Monday, Jan 4, 2027');
  expect(rangeWords('2027-01-04', '2027-01-04')).toBe('Monday, Jan 4');
  expect(rangeWords('2027-01-04', '2027-01-08')).toBe('Monday, Jan 4 to Friday, Jan 8');
});

it('keeps open items and the newest answer in front, everything else under Earlier', () => {
  const s = splitRequests([
    req({ id: 'old-reject', status: 'rejected', ...at(1) }),
    req({ id: 'returned', status: 'returned', ...at(2) }),
    req({ id: 'now', status: 'pending', ...at(3) }),
    visit({ id: 'revoked', status: 'revoked', ...at(4) }),
    visit({ id: 'ended', status: 'expired', ...at(5) }),
  ]);
  expect(ids(s.fobs)).toEqual(['now']);
  expect(ids(s.visits)).toEqual(['ended']);
  expect(ids(s.earlier)).toEqual(['revoked', 'returned', 'old-reject']);
});

it.each([
  [[], 'new', true],
  [[req({ status: 'pending' })], null, true],
  [[req({ status: 'ready' })], null, true],
  [[req({ status: 'active' })], 'replacement', true],
  [[req({ status: 'lost' })], 'replacement', true],
  [[req({ status: 'rejected' })], null, true],
  [[req({ status: 'expired' })], 'new', true],
  [[req({ status: 'returned' })], 'new', true],
  [[visit({ status: 'pending' })], 'new', false],
  [[visit({ status: 'approved' })], 'new', false],
  [[visit({ status: 'expired' })], 'new', true],
])('offers the right next actions for %#', (requests, fob, canVisit) => {
  expect(actionsFor(requests)).toEqual({ fob, visit: canVisit });
});
