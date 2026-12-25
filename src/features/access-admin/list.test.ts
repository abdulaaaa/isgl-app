import { ago, fobRow, NOW, row } from './fixtures.testutil';
import { emptyText, FILTERS, itemsFor, matches, type ListData, type ViewKey } from './list';

const data: ListData = {
  requests: [
    row({ id: 'p' }),
    row({ id: 'rd', name: 'Bilal Example', status: 'ready', fobKey: '7' }),
    row({ id: 'ac', name: 'Celia Example', status: 'active', fobKey: '42' }),
    row({ id: 'ex', name: 'Dawud Example', status: 'active' }, { status: 'expired' }),
    row({ id: 'nm', name: 'Eman Example', status: 'active', numberMissing: true }),
    row({ id: 'rv', name: 'Farid Example', status: 'returned', numberMissing: true }),
    row({ id: 't', name: 'Test Person', isTest: true, email: '', phone: '' }),
  ],
  fobs: [
    fobRow({ number: '42', requestId: 'ac', holderName: 'Celia Example' }),
    fobRow({ number: '7', requestId: 'rd', status: 'ready', holderName: 'Bilal Example' }),
    fobRow(
      { number: '9', requestId: 'ex', holderName: 'Dawud Example' },
      { status: 'expired', doorUpdate: true },
    ),
    fobRow(
      { number: '13', requestId: 't', status: 'lost', holderName: 'Test Person' },
      { doorUpdate: true },
    ),
  ],
  visitors: [
    row({ id: 'v1', kind: 'visit', visitStart: '2026-12-28', visitEnd: '2026-12-29' }),
    row({
      id: 'v2',
      kind: 'visit',
      status: 'approved',
      visitStart: '2026-12-24',
      visitEnd: '2026-12-25',
      partySize: 4,
    }),
    row(
      { id: 'v3', kind: 'visit', status: 'approved', visitEnd: '2026-12-01' },
      { status: 'expired' },
    ),
    row({ id: 'v4', kind: 'visit', status: 'rejected' }),
  ],
};

const ids = (view: ViewKey, filter: string) =>
  itemsFor(view, data, NOW)
    .filter((i) => i.filters.includes(filter))
    .map((i) => i.id);

it.each<[ViewKey, string, string[]]>([
  ['requests', 'todo', ['p', 't']],
  ['requests', 'ready', ['rd']],
  ['requests', 'active', ['ac', 'nm']],
  ['requests', 'all', ['p', 'rd', 'ac', 'ex', 'nm', 'rv', 't']],
  ['fobs', 'all', ['ac', 'rd', 'ex', 't']],
  ['fobs', 'active', ['ac']],
  ['fobs', 'door', ['ex', 't']],
  ['fobs', 'expired', ['ex']],
  ['fobs', 'lost', ['t']],
  ['fobs', 'missing', ['nm']],
  ['visitors', 'todo', ['v1']],
  ['visitors', 'current', ['v2']],
  ['visitors', 'past', ['v3', 'v4']],
])('%s / %s', (view, filter, expected) => {
  expect(ids(view, filter)).toEqual(expected);
});

it('starts each view on its first filter', () => {
  expect(FILTERS.requests[0]?.key).toBe('todo');
  expect(FILTERS.fobs[0]?.key).toBe('all');
  expect(FILTERS.visitors[0]?.key).toBe('todo');
});

it('gives one line of context per row', () => {
  const context = (view: ViewKey, id: string) =>
    itemsFor(view, data, NOW).find((i) => i.id === id)?.context;
  expect(context('requests', 'p')).toBe('Waiting 12 days');
  expect(context('requests', 'ac')).toBe('Fob 42');
  expect(context('requests', 'nm')).toBe('Number missing');
  expect(context('fobs', 'ex')).toBe('Fob 9 \u00b7 still opens the door');
  expect(context('visitors', 'v2')).toBe('Dec 24 to Dec 25 \u00b7 4 people');
  expect(context('visitors', 'v1')).toBe('Dec 28 to Dec 29 \u00b7 waiting 12 days');
});

it('marks test records, on fob rows too', () => {
  expect(itemsFor('fobs', data, NOW).find((i) => i.id === 't')?.test).toBe(true);
  expect(itemsFor('requests', data, NOW).find((i) => i.id === 'p')?.test).toBe(false);
});

it('names a deleted account rather than showing a blank row', () => {
  const items = itemsFor('fobs', { fobs: [fobRow({ holderName: '' })] }, NOW);
  expect(items[0]?.name).toBe('Deleted account');
});

it.each([
  ['amina', true],
  ['  EXAMPLE.COM ', true],
  ['(765) 555-0101', true],
  ['0101', true],
  ['0042', true],
  ['42', true],
  ['43', false],
  ['zed', false],
  ['', true],
])('search %j', (query, found) => {
  const item = itemsFor('requests', { requests: [row({ fobKey: '42', createdAt: ago(1) })] }, NOW);
  expect(matches(item[0]!, query)).toBe(found);
});

it.each(['0732', '732', '73'])('finds a fob printed with a zero by %s', (query) => {
  const [item] = itemsFor('requests', { requests: [row({ createdAt: ago(1) })] }, NOW);
  expect(matches({ ...item!, fobNumber: '0732' }, query)).toBe(true);
});

it('says what an empty list means', () => {
  expect(emptyText('requests', 'todo')).toBe('Nothing waiting.');
  expect(emptyText('fobs', 'door')).toBe('Nothing to remove from the door system.');
});
