import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import type { HomeReply } from '../../../shared/fobReplies';
import type { ManagerArea } from '../../../shared/fobs';
import type { Register, RegisterRecord } from '../../../shared/registers';
import type { AuthState } from '../../auth';
import { makeWrap } from '../day/screenTestUtil.testutil';
import { detail, maintenance, NOW } from '../services-admin/fixtures.testutil';
import ListsScreen from './ListsScreen';
import { fromRequest, listsDetail, listsFor } from './words';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-symbols', () => {
  const { View: MockView } = require('react-native');
  return { SymbolView: (props: object) => <MockView testID="symbol" {...props} /> };
});
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, setParams: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
/* eslint-enable @typescript-eslint/no-require-imports */

let mockAuth: AuthState;
const mockCall = jest.fn();
jest.mock('../../auth', () => ({
  useAuth: () => mockAuth,
  callFunction: (...args: unknown[]) => mockCall(...args),
  onSignedOut: () => () => undefined,
}));

const user = { uid: 'm1', email: 'bilal@example.com', emailVerified: true, name: 'Bilal Example' };
const refused = (reason: string) => Object.assign(new Error('x'), { details: { reason } });
const record = (id: string, values: Record<string, string>, version = 1): RegisterRecord => ({
  id,
  version,
  values,
  updatedAt: NOW.getTime(),
  updatedBy: 'Sara',
});
const car = (plate: string, over: Record<string, string> = {}) =>
  record(`IN-${plate}`, { plate, region: 'IN', name: 'Amina Example', ...over });
const ROOMS = [record('room-2', { name: '102' }), record('room-1', { name: '101' })];
const STAYS = [
  record('s-past', {
    room: 'room-1',
    name: 'Past Example',
    from: '2026-11-01',
    until: '2026-11-05',
  }),
  record('s-next', {
    room: 'room-1',
    name: 'Next Example',
    from: '2027-01-04',
    until: '2027-01-08',
  }),
  record('s-now', { room: 'room-2', name: 'Now Example', from: '2026-12-20', until: '2026-12-28' }),
];

type Sent = { action: string; register?: Register } & Record<string, unknown>;
let lists: Partial<Record<Register, RegisterRecord[]>>;
let onChange: (sent: Sent) => unknown;

function server({
  areas = ['parking', 'housing', 'maintenance'],
  isLead = false,
  full = false,
  notCopied = 0,
}: { areas?: ManagerArea[]; isLead?: boolean; full?: boolean; notCopied?: number } = {}) {
  mockCall.mockImplementation(async (fn: string, sent: Sent) => {
    if (fn === 'fobMember') {
      return {
        requests: [],
        isManager: false,
        managerAreas: areas,
        isLead,
        visitorEmail: null,
        profile: { name: '', phone: '', gender: null },
        canViewPinToday: null,
      } satisfies HomeReply;
    }
    if (fn === 'serviceAdmin') return detail(maintenance());
    if (sent.action === 'list') return { records: lists[sent.register!] ?? [], full, notCopied };
    return onChange(sent);
  });
}
const changes = () =>
  mockCall.mock.calls
    .filter(([fn, sent]) => fn === 'registerAdmin' && sent.action !== 'list')
    .map(([, sent]) => sent as Sent);

const press = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole('button', { name }));
const type = async (label: string, text: string) =>
  fireEvent.changeText(await screen.findByLabelText(label), text);
async function show(params: Record<string, string> = {}) {
  mockParams = params;
  await render(<ListsScreen />, { wrapper: makeWrap() });
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['setImmediate', 'queueMicrotask'] });
  jest.clearAllMocks();
  mockAuth = { status: 'signedIn', user } as AuthState;
  lists = {};
  onChange = ({ id, version, values }) => ({
    record: record(id as string, values as Record<string, string>, (version as number) + 1),
  });
  server();
});
afterEach(async () => {
  await act(async () => jest.runOnlyPendingTimers());
  jest.useRealTimers();
});

describe('who sees what', () => {
  it('offers only the lists of someone\u2019s areas', () => {
    expect(listsFor([])).toEqual([]);
    expect(listsFor(['fobs'])).toEqual(['staffLinks']);
    expect(listsFor(['parking'])).toEqual(['vehicles', 'violations', 'staffLinks']);
    expect(listsDetail(['fobs'])).toBe('Staff links');
    expect(listsDetail(['parking', 'housing'])).toBe('Parking, housing and staff links');
  });

  it('asks for nothing until someone is signed in', async () => {
    mockAuth = { status: 'signedOut' } as AuthState;
    await show();
    expect(screen.getByText('Sign in to see the lists')).toBeTruthy();
    expect(mockCall).not.toHaveBeenCalled();
  });

  it('tells everyone else that it is for managers', async () => {
    server({ areas: [] });
    await show({ list: 'vehicles' });
    expect(await screen.findByText('Only managers can open this page.')).toBeTruthy();
    expect(mockCall.mock.calls.filter(([fn]) => fn === 'registerAdmin')).toEqual([]);
  });

  it('shows staff links to every manager, but only leads can change them', async () => {
    lists.staffLinks = [record('l1', { title: 'Budget', url: 'https://example.com/b' })];
    server({ areas: ['fobs'] });
    await show();
    expect(await screen.findByRole('link', { name: 'Open example.com' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Budget|Add/ })).toBeNull();
  });
});

describe('vehicles', () => {
  it('finds a plate however it is typed, and says whether it is allowed', async () => {
    lists.vehicles = [
      car('ABC123'),
      car('OLD1', { until: '2026-12-23' }),
      car('NEW1', { from: '2026-12-25' }),
      car('LAST1', { until: '2026-12-24' }),
    ];
    await show();
    expect(await screen.findByRole('button', { name: /^IN ABC123, Allowed,/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^IN OLD1, No longer allowed/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^IN NEW1, Not allowed yet/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^IN LAST1, Allowed,/ })).toBeTruthy();
    await type('Search', 'abc-12');
    expect(screen.getByText('1 found')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /OLD1/ })).toBeNull();
    await type('Search', 'zzz');
    expect(screen.getByText('Nothing here matches \u201czzz\u201d.')).toBeTruthy();
  });

  it('never lets an incomplete list look complete', async () => {
    server({ full: true, notCopied: 2 });
    await show();
    expect(await screen.findByText(/^2 records in the older portal/)).toBeTruthy();
    expect(await screen.findByText('This isn\u2019t the whole list')).toBeTruthy();
  });

  it('adds one, after pointing out what is missing', async () => {
    await show();
    await press('Add a vehicle');
    await type('Plate', 'x');
    await press('Save');
    expect(screen.getByText('Enter 2 to 12 letters or numbers.')).toBeTruthy();
    expect(screen.getByText('Enter the state, like IN.')).toBeTruthy();
    expect(changes()).toEqual([]);
    await type('Plate', 'xyz 99');
    await type('State', 'in');
    await type('Whose is it?', 'Omar Example');
    await press('Save');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).toBeNull());
    expect(changes()).toEqual([
      {
        action: 'save',
        register: 'vehicles',
        id: 'IN-XYZ99',
        version: 0,
        values: { plate: 'XYZ99', region: 'IN', name: 'Omar Example' },
      },
    ]);
  });

  it('keeps what was typed when the plate is on the list already', async () => {
    onChange = () => Promise.reject(refused('exists'));
    await show();
    await press('Add a vehicle');
    await type('Plate', 'ABC123');
    await type('State', 'IN');
    await type('Whose is it?', 'Omar Example');
    await press('Save');
    expect(await screen.findByText(/on the list already/)).toBeTruthy();
    expect(screen.getByLabelText('Plate').props.value).toBe('ABC123');
  });

  it('changes and removes one, naming the version it saw', async () => {
    lists.vehicles = [car('ABC123')];
    await show();
    await press(/^IN ABC123/);
    expect(screen.queryByLabelText('Plate')).toBeNull();
    await type('Room or unit (optional)', '4');
    await press('Save');
    await waitFor(() => expect(changes()).toHaveLength(1));
    expect(changes()[0]).toMatchObject({ version: 1, values: { unit: '4', plate: 'ABC123' } });
    onChange = () => ({ removed: true });
    await press(/^IN ABC123/);
    await press('Remove');
    expect(changes()).toHaveLength(1);
    await press('Remove for good');
    await waitFor(() => expect(changes()).toHaveLength(2));
    expect(changes()[1]).toMatchObject({ action: 'remove', id: 'IN-ABC123' });
  });

  it('says so when someone else removed it first', async () => {
    lists.vehicles = [car('ABC123')];
    onChange = () => {
      lists.vehicles = [];
      return Promise.reject(refused('changed'));
    };
    await show();
    await press(/^IN ABC123/);
    await press('Save');
    expect(await screen.findByText(/Someone else changed this first/)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: /^IN ABC123/ })).toBeNull());
    expect(screen.getByText(/Someone else changed this first/)).toBeTruthy();
  });
});

describe('housing', () => {
  it('shows who is here, then who is coming, then past stays', async () => {
    lists = { rooms: ROOMS, stays: STAYS };
    await show({ list: 'stays' });
    await screen.findByRole('button', { name: /^Now Example/ });
    const names = screen
      .getAllByRole('button', { name: /Example, / })
      .map((b) => String(b.props.accessibilityLabel).split(', ').slice(0, 3).join(', '));
    expect(names).toEqual([
      'Now Example, Here now, Room 102',
      'Next Example, Coming up, Room 101',
      'Past Example, Past, Room 101',
    ]);
  });

  it('shows which rooms are free today', async () => {
    lists = { rooms: ROOMS, stays: STAYS };
    await show({ list: 'rooms' });
    expect(await screen.findByRole('button', { name: /^Room 101, Free today/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Room 102, Now Example until/ })).toBeTruthy();
  });

  it('asks for rooms before stays', async () => {
    await show({ list: 'stays' });
    expect(await screen.findByText('Add your rooms first')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a stay' })).toBeNull();
    await press('Go to rooms');
    expect(router.setParams).toHaveBeenCalledWith({ list: 'rooms' });
  });

  it('says when the room is taken', async () => {
    lists = { rooms: ROOMS, stays: STAYS };
    onChange = () => Promise.reject(refused('room-taken'));
    await show({ list: 'stays' });
    await press(/^Next Example/);
    fireEvent.press(screen.getByRole('radio', { name: '102' }));
    await press('Save');
    expect(await screen.findByText(/Someone else has that room/)).toBeTruthy();
    expect(changes()[0]).toMatchObject({ values: { room: 'room-2' } });
  });
});

describe('repairs', () => {
  it('starts one from a report, without putting what it says in the address', async () => {
    await show({ list: 'repairs', request: 'r1' });
    expect((await screen.findByLabelText('Where?')).props.value).toBe('Kitchen sink');
    expect(screen.getByRole('radio', { name: 'Plumbing' })).toBeChecked();
    fireEvent.press(screen.getByRole('radio', { name: 'Fixed' }));
    await type('Cost in dollars (optional)', '$40');
    await press('Save');
    expect(await screen.findByText('Choose a day.')).toBeTruthy();
    expect(changes()).toEqual([]);
  });

  it('has nothing to start from once the details are removed', () => {
    expect(fromRequest(maintenance({ location: '' }))).toBeNull();
    expect(fromRequest(maintenance())).toMatchObject({ register: 'repairs' });
  });
});
