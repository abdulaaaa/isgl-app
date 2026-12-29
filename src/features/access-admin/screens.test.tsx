import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import type { DetailReply } from '../../../shared/fobReplies';
import type { AuthState } from '../../auth';
import { makeWrap } from '../day/screenTestUtil.testutil';
import DetailScreen from './DetailScreen';
import { ago, detail, event, fob, fobRow, NOW, row } from './fixtures.testutil';
import HandOverScreen from './HandOverScreen';
import ListScreen from './ListScreen';
import ManagersScreen from './ManagersScreen';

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
const mockParamListeners = new Set<() => void>();
jest.mock('expo-router', () => {
  const { useSyncExternalStore } = require('react');
  return {
    router: {
      push: jest.fn(),
      back: jest.fn(),
      replace: jest.fn(),
      canGoBack: jest.fn(() => true),
      setParams: jest.fn((next: Record<string, string>) => {
        mockParams = { ...mockParams, ...next };
        mockParamListeners.forEach((l) => l());
      }),
    },
    useLocalSearchParams: () =>
      useSyncExternalStore(
        (l: () => void) => {
          mockParamListeners.add(l);
          return () => mockParamListeners.delete(l);
        },
        () => mockParams,
      ),
  };
});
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

type Sent = { action: string; view?: string } & Record<string, unknown>;

/** Answers like the fobAdmin function; `change` handles everything that is not a read. */
function server({
  requests = [row()],
  fobs = [] as ReturnType<typeof fobRow>[],
  visitors = [] as ReturnType<typeof row>[],
  record = detail(),
  change,
}: {
  requests?: ReturnType<typeof row>[];
  fobs?: ReturnType<typeof fobRow>[];
  visitors?: ReturnType<typeof row>[];
  record?: DetailReply;
  change?: (sent: Sent) => DetailReply | Promise<DetailReply>;
} = {}) {
  let current = record;
  mockCall.mockImplementation(async (_: string, sent: Sent) => {
    if (sent.action === 'list') {
      return sent.view === 'fobs'
        ? { fobs }
        : sent.view === 'visitors'
          ? { visitors }
          : { requests };
    }
    if (sent.action === 'overview') return { manager: { name: 'Bilal Example' }, counts: {} };
    if (sent.action === 'detail') return current;
    if (change) current = await change(sent);
    return current;
  });
}

/** Everything sent that changes something. */
const changes = () =>
  mockCall.mock.calls
    .map(([, sent]) => sent as Sent)
    .filter((s) => !['list', 'detail', 'overview'].includes(s.action));

const show = (ui: React.ReactElement) => render(ui, { wrapper: makeWrap() });
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);
const open = () => show(<DetailScreen requestId="r1" />);
const found = (text: string | RegExp) => screen.findByText(text);

beforeEach(() => {
  jest.useFakeTimers({
    now: NOW,
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'performance',
      'hrtime',
    ],
  });
  mockAuth = { status: 'signedIn', user };
  mockParams = {};
  mockCall.mockReset();
  jest.mocked(router.push).mockClear();
  jest.mocked(router.replace).mockClear();
  server();
});
afterEach(() => jest.useRealTimers());

const SCREENS = [
  ['list', <ListScreen key="l" />],
  ['detail', <DetailScreen key="d" requestId="r1" />],
  ['hand over', <HandOverScreen key="n" />],
  ['managers', <ManagersScreen key="m" />],
] as const;

describe.each(SCREENS)('access to the %s screen', (_, ui) => {
  it('waits for sign-in without asking for anything', async () => {
    mockAuth = { status: 'loading' };
    await show(ui);
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(mockCall).not.toHaveBeenCalled();
  });

  it('sends a signed-out visitor to the Access page', async () => {
    mockAuth = { status: 'signedOut' };
    await show(ui);
    await press('Go to Services');
    expect(router.push).toHaveBeenCalledWith('/access');
    expect(mockCall).not.toHaveBeenCalled();
  });

  it('shows only a message to someone who is not a manager', async () => {
    mockCall.mockRejectedValue(refused('not-manager'));
    await show(ui);
    expect(await found('Only key fob managers can open this page.')).toBeTruthy();
    expect(screen.queryByText(/Amina/)).toBeNull();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByLabelText('Fob number')).toBeNull();
    expect(screen.queryByRole('button', { name: /Hand over/ })).toBeNull();
  });
});

describe('list', () => {
  it('has a button that looks in the older portal now', async () => {
    await show(<ListScreen />);
    expect(await found('Amina Example')).toBeTruthy();
    server({ requests: [row({ name: 'Just Added' })] });
    await press('Refresh');
    expect(await found('Just Added')).toBeTruthy();
    expect(mockCall).toHaveBeenCalledWith('fobAdmin', {
      action: 'list',
      view: 'requests',
      refresh: true,
    });
  });

  const requests = [
    row(),
    row({ id: 'r2', name: 'Bilal Example', status: 'ready', fobKey: '7', email: 'b@example.org' }),
    row({ id: 'r3', name: 'Celia Example', status: 'active', fobKey: '42', isTest: true }),
  ];

  it('opens on the requests still to do, with counts', async () => {
    server({ requests });
    await show(<ListScreen />);
    expect(await found('Amina Example')).toBeTruthy();
    expect(screen.queryByText('Bilal Example')).toBeNull();
    expect(screen.getByText('Waiting 12 days')).toBeTruthy();
    for (const name of ['To do, 1', 'Ready, 1', 'Active, 1', 'All, 3']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });

  it('filters, and labels test records', async () => {
    server({ requests });
    await show(<ListScreen />);
    await found('Amina Example');
    await press('Active, 1');
    expect(screen.getByText('Celia Example')).toBeTruthy();
    expect(screen.getByText('Test')).toBeTruthy();
    expect(screen.queryByText('Amina Example')).toBeNull();
    await press('Ready, 1');
    expect(screen.getByText('Bilal Example')).toBeTruthy();
    await press('All, 3');
    expect(screen.getByText('Amina Example')).toBeTruthy();
    expect(screen.getByText('Celia Example')).toBeTruthy();
  });

  it('searches, and offers to clear a search that finds nothing', async () => {
    server({ requests });
    await show(<ListScreen />);
    await found('Amina Example');
    await press('All, 3');
    await type('Search', '0042');
    expect(screen.getByText('Celia Example')).toBeTruthy();
    expect(screen.queryByText('Amina Example')).toBeNull();
    expect(screen.getByText('1 match')).toBeTruthy();
    await type('Search', 'zed');
    expect(screen.getByText('No match for \u201Czed\u201D')).toBeTruthy();
    await press('Clear');
    expect(screen.getByText('Amina Example')).toBeTruthy();
  });

  it('says when nothing is waiting', async () => {
    server({ requests: [] });
    await show(<ListScreen />);
    expect(await found('Nothing waiting.')).toBeTruthy();
  });

  it('keeps the view in the address and ignores an unknown one', async () => {
    mockParams = { view: 'nonsense' };
    server({
      visitors: [row({ id: 'v1', kind: 'visit', name: 'Dawud Example', visitEnd: '2026-12-30' })],
    });
    await show(<ListScreen />);
    expect(await found('Amina Example')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Visitors' }));
    expect(router.setParams).toHaveBeenCalledWith({ view: 'visitors' });
    expect(await found('Dawud Example')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'To do, 1' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Past, 0' })).toBeTruthy();
  });

  it('points to fobs that still open the door', async () => {
    server({
      requests,
      fobs: [
        fobRow({ requestId: 'r3', holderName: 'Celia Example' }),
        fobRow(
          { number: '9', requestId: 'r9', holderName: 'Eman Example', status: 'lost' },
          { doorUpdate: true },
        ),
      ],
    });
    await show(<ListScreen />);
    expect(await found('1 fob still opens the door')).toBeTruthy();
    await press('Show it');
    expect(router.setParams).toHaveBeenCalledWith({ view: 'fobs' });
    expect(await found('Eman Example')).toBeTruthy();
    expect(screen.queryByText('Celia Example')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Door system to do, 1', selected: true }),
    ).toBeTruthy();
  });

  it('opens a record and the hand-over page', async () => {
    await show(<ListScreen />);
    await found('Amina Example');
    await press(/^Amina Example/);
    expect(router.push).toHaveBeenCalledWith('/access/manage/r1');
    await press('Hand over a fob');
    expect(router.push).toHaveBeenCalledWith('/access/manage/new');
  });

  it('offers to try again when loading fails', async () => {
    mockCall.mockRejectedValue(new Error('offline'));
    await show(<ListScreen />);
    expect(await found('The list couldn\u2019t be loaded')).toBeTruthy();
    server();
    await press('Try again');
    expect(await found('Amina Example')).toBeTruthy();
  });
});

const ready = detail({
  row: row({ status: 'ready', fobKey: '42' }, { fob: fob({ status: 'ready', issuedAt: null }) }),
});
const active = detail({ row: row({ status: 'active', fobKey: '42' }, { fob: fob() }) });
const revoked = detail({
  row: row(
    { status: 'revoked', fobKey: '42' },
    {
      fob: fob({ status: 'revoked', doorUpdate: { state: 'needed', by: null, at: null } }),
      doorUpdate: true,
    },
  ),
});
const visit = (status: 'pending' | 'approved') =>
  detail({
    row: row({
      kind: 'visit',
      status,
      visitStart: '2026-12-28',
      visitEnd: '2026-12-29',
      partySize: 3,
      purpose: 'Family visit',
    }),
  });

describe('a pending request', () => {
  it('approves with a fob number', async () => {
    server({ change: () => ready });
    await open();
    await found('Amina Example');
    await type('Fob number', '0042');
    await press('Approve');
    await waitFor(() =>
      expect(changes()).toEqual([{ action: 'approve', requestId: 'r1', fobNumber: '0042' }]),
    );
    expect(await screen.findByRole('button', { name: 'Mark as handed over' })).toBeTruthy();
  });

  it('can add an end date and a message', async () => {
    await open();
    await found('Amina Example');
    await type('Fob number', '42');
    await press('Add an end date or message');
    await press('Other');
    await type('Month', '3');
    await type('Day', '5');
    await type('Year', '2020');
    await press('Approve');
    expect(screen.getByText('Pick a date after today.')).toBeTruthy();
    expect(changes()).toEqual([]);
    await type('Year', '2027');
    await type('Message to the member', 'Pick it up after Isha');
    await press('Approve');
    await waitFor(() =>
      expect(changes()).toEqual([
        {
          action: 'approve',
          requestId: 'r1',
          fobNumber: '42',
          expiresAt: '2027-03-05',
          message: 'Pick it up after Isha',
        },
      ]),
    );
  });

  it('asks for the number before sending', async () => {
    await open();
    await found('Amina Example');
    await press('Approve');
    expect(screen.getByText('Enter the fob number.')).toBeTruthy();
    expect(changes()).toEqual([]);
  });

  it('shows a held number on the number field', async () => {
    server({
      change: () => {
        throw refused('fob-held');
      },
    });
    await open();
    await found('Amina Example');
    await type('Fob number', '42');
    await press('Approve');
    expect(await found('That fob number is already in use, or it was lost.')).toBeTruthy();
    expect(screen.getByLabelText('Fob number').props['aria-invalid']).toBe(true);
  });

  it('shows other refusals next to the action', async () => {
    server({
      change: () => {
        throw refused('wrong-status');
      },
    });
    await open();
    await found('Amina Example');
    await type('Fob number', '42');
    await press('Approve');
    expect(
      await found('This has changed since you opened it. Check it and try again.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Fob number').props['aria-invalid']).toBeUndefined();
  });

  it('rejects only with a reason', async () => {
    await open();
    await found('Amina Example');
    await press('Reject');
    expect(screen.getByText('The member will see this.')).toBeTruthy();
    await press('Confirm rejection');
    expect(screen.getByText('Write a short reason.')).toBeTruthy();
    expect(changes()).toEqual([]);
    await type('Reason', 'Not a member yet');
    await press('Confirm rejection');
    await waitFor(() =>
      expect(changes()).toEqual([
        { action: 'reject', requestId: 'r1', message: 'Not a member yet' },
      ]),
    );
  });

  it('sends once on a double tap', async () => {
    server({ change: () => new Promise<DetailReply>(() => undefined) });
    await open();
    await found('Amina Example');
    await type('Fob number', '42');
    const button = screen.getByRole('button', { name: 'Approve' });
    await act(async () => {
      fireEvent.press(button);
      fireEvent.press(button);
    });
    await fireEvent.press(button);
    expect(changes()).toHaveLength(1);
  });

  it('warns about fobs they already hold and links their other requests', async () => {
    server({
      record: detail({
        heldFobs: [{ key: '42', number: '42' }],
        others: [{ id: 'r7', kind: 'visit', status: 'rejected', createdAt: ago(40) }],
      }),
    });
    await open();
    expect(await found('Also holds fob 42')).toBeTruthy();
    await press('Visit, Rejected, asked Nov 14');
    expect(router.push).toHaveBeenCalledWith('/access/manage/r7');
  });
});

describe('details', () => {
  it('has tappable phone and email', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
    server({
      record: detail({
        row: row({ source: 'portal', note: 'Evenings are best', gender: 'female' }),
      }),
    });
    await open();
    await found('Amina Example');
    await fireEvent.press(screen.getByRole('link', { name: 'Call 7655550101' }));
    await fireEvent.press(screen.getByRole('link', { name: 'Email amina@example.com' }));
    expect(openURL.mock.calls.map(([url]) => url)).toEqual([
      'tel:7655550101',
      'mailto:amina@example.com',
    ]);
    expect(screen.getByText('From the portal')).toBeTruthy();
    expect(screen.getByText('Evenings are best')).toBeTruthy();
    expect(screen.getByText('Female')).toBeTruthy();
    openURL.mockRestore();
  });

  it('shows the reply for a repeat record as it is', async () => {
    server({ record: detail({ row: row({ id: 'main', name: 'Bilal Example' }) }) });
    await open();
    expect(await found('Bilal Example')).toBeTruthy();
  });

  it('links an account by email', async () => {
    server({
      record: detail({ canLink: true }),
      change: () => {
        throw refused('not-found');
      },
    });
    await open();
    await found('Amina Example');
    await press('Link to an account');
    await type('Account email', 'nobody');
    await press('Link account');
    expect(screen.getByText('Enter a full email address.')).toBeTruthy();
    await type('Account email', 'Nobody@example.com');
    await press('Link account');
    expect(await found('No account uses that email.')).toBeTruthy();
    expect(changes()).toEqual([
      { action: 'linkMember', requestId: 'r1', email: 'nobody@example.com' },
    ]);
  });
});

describe('actions by state', () => {
  it('hands over a ready fob', async () => {
    server({ record: ready, change: () => active });
    await open();
    await found('Amina Example');
    await press('Mark as handed over');
    await waitFor(() => expect(changes()).toEqual([{ action: 'handOver', requestId: 'r1' }]));
    expect(await screen.findByRole('button', { name: 'Mark as returned' })).toBeTruthy();
  });

  it('asks before marking a fob as returned', async () => {
    server({ record: active });
    await open();
    await found('Amina Example');
    await press('Mark as returned');
    expect(screen.getByText(/can\u2019t be undone/)).toBeTruthy();
    // Nothing else can be pressed by mistake while it asks.
    expect(screen.queryByRole('button', { name: 'Revoke' })).toBeNull();
    expect(changes()).toEqual([]);
    await press('Confirm return');
    await waitFor(() =>
      expect(changes()).toEqual([{ action: 'changeFob', requestId: 'r1', to: 'returned' }]),
    );
  });

  it('changes a number', async () => {
    server({ record: ready });
    await open();
    await found('Amina Example');
    await press('Change number');
    await type('New fob number', '042');
    await press('Save number');
    expect(screen.getByText('That is already the number.')).toBeTruthy();
    await type('New fob number', '43');
    await press('Save number');
    await waitFor(() =>
      expect(changes()).toEqual([{ action: 'setFobNumber', requestId: 'r1', fobNumber: '43' }]),
    );
  });

  it('sets and removes an end date', async () => {
    server({ record: active });
    await open();
    await found('Amina Example');
    await press('Set end date');
    await press('Save end date');
    expect(screen.getByText('Pick an end date.')).toBeTruthy();
    await press('6 months');
    await press('Save end date');
    await waitFor(() =>
      expect(changes()).toEqual([
        { action: 'setExpiry', requestId: 'r1', expiresAt: '2027-06-24' },
      ]),
    );
  });

  it.each([
    [ready, 'Take back number', 'Confirm take back', { action: 'undoAssign' }],
    [active, 'Report lost', 'Confirm lost', { action: 'changeFob', to: 'lost' }],
    [active, 'Revoke', 'Confirm revoke', { action: 'changeFob', to: 'revoked' }],
    [visit('approved'), 'End this visit', 'Confirm end visit', { action: 'revokeVisit' }],
    [
      visit('approved'),
      'Stop giving this person the door PIN',
      'Confirm stop',
      { action: 'setBlocked', blocked: true },
    ],
  ])('asks before doing it (%#)', async (record, button, confirm, sent) => {
    server({ record });
    await open();
    await found('Amina Example');
    await press(button);
    expect(changes()).toEqual([]);
    await press('Cancel');
    expect(screen.queryByRole('button', { name: confirm })).toBeNull();
    await press(button);
    await press(confirm);
    await waitFor(() => expect(changes()).toEqual([{ ...sent, requestId: 'r1' }]));
  });

  it('reminds about the door after a revoke, until confirmed', async () => {
    const done = detail({
      row: row({ status: 'revoked', fobKey: '42' }, { fob: fob({ status: 'revoked' }) }),
    });
    server({ record: active, change: (s) => (s.action === 'changeFob' ? revoked : done) });
    await open();
    await found('Amina Example');
    await press('Revoke');
    await press('Confirm revoke');
    expect(await found('This fob still opens the door')).toBeTruthy();
    expect(
      screen.getByText('Remove number 42 in the door system, then confirm here.'),
    ).toBeTruthy();
    expect(screen.queryByText(/access is (now )?off|turned off|disabled/i)).toBeNull();
    await press('I\u2019ve removed it');
    await waitFor(() => expect(screen.queryByText('This fob still opens the door')).toBeNull());
    expect(changes().at(-1)).toEqual({ action: 'confirmDoorUpdate', requestId: 'r1' });
  });

  it('marks a lost fob as found', async () => {
    server({
      record: detail({
        row: row({ status: 'lost', fobKey: '42' }, { fob: fob({ status: 'lost' }) }),
      }),
    });
    await open();
    await found('Amina Example');
    await press('Found again');
    await waitFor(() =>
      expect(changes()).toEqual([{ action: 'changeFob', requestId: 'r1', to: 'active' }]),
    );
  });

  it('asks for a missing number first', async () => {
    server({ record: detail({ row: row({ status: 'active', numberMissing: true }) }) });
    await open();
    await found('Amina Example');
    expect(screen.queryByRole('button', { name: 'Set end date' })).toBeNull();
    await type('Fob number', '51');
    await press('Add fob number');
    await waitFor(() =>
      expect(changes()).toEqual([{ action: 'setFobNumber', requestId: 'r1', fobNumber: '51' }]),
    );
  });

  it('approves a visit', async () => {
    server({ record: visit('pending') });
    await open();
    await found('Amina Example');
    expect(screen.queryByLabelText('Fob number')).toBeNull();
    expect(screen.getByText('Family visit')).toBeTruthy();
    await press('Approve visit');
    await waitFor(() => expect(changes()).toEqual([{ action: 'approve', requestId: 'r1' }]));
  });

  it('says the shared PIN is changed at the door', async () => {
    server({ record: visit('approved') });
    await open();
    await found('Amina Example');
    await press('End this visit');
    expect(screen.getByText(/PIN is shared, so change it at the door/)).toBeTruthy();
  });

  it('can allow the door PIN again', async () => {
    server({ record: { ...visit('approved'), blocked: true } });
    await open();
    await found('Amina Example');
    await press('Allow the door PIN again');
    await waitFor(() =>
      expect(changes()).toEqual([{ action: 'setBlocked', requestId: 'r1', blocked: false }]),
    );
  });
});

describe('notes and history', () => {
  it('adds a note and clears the box', async () => {
    server({
      change: () => detail({ events: [event({ type: 'note', note: 'Called them', at: ago(0) })] }),
    });
    await open();
    await found('Amina Example');
    expect(screen.getByText('Only managers see notes.')).toBeTruthy();
    await press('Save note');
    expect(screen.getByText('Write the note first.')).toBeTruthy();
    await type('Add a note', 'Called them');
    await press('Save note');
    expect(await found('Bilal Example added a note')).toBeTruthy();
    expect(screen.getByText('Called them')).toBeTruthy();
    expect(screen.getByText('Today, 12:00 PM')).toBeTruthy();
    expect(screen.getByLabelText('Add a note').props.value).toBe('');
    expect(changes()).toEqual([{ action: 'addNote', requestId: 'r1', note: 'Called them' }]);
  });

  it('lists what happened in plain sentences', async () => {
    server({
      record: detail({
        events: [event({ id: 'e2', type: 'emailFailed' }), event({ id: 'e1' })],
      }),
    });
    await open();
    expect(await found('The email could not be sent')).toBeTruthy();
    expect(screen.getByText('Bilal Example approved it')).toBeTruthy();
  });
});

describe('hand over a fob', () => {
  it('checks the form, sends once and moves to the new record', async () => {
    server({ change: () => detail({ row: row({ id: 'new1' }) }) });
    await show(<HandOverScreen />);
    await screen.findByLabelText('Name');
    expect(
      screen.getByText('If they sign in with this email they\u2019ll see the fob in the app.'),
    ).toBeTruthy();
    await press('Hand over');
    expect(screen.getByText('Enter their name.')).toBeTruthy();
    expect(screen.getByText('Enter the fob number.')).toBeTruthy();
    await type('Name', 'Farid Example');
    await type('Fob number', '88');
    await type('Email (optional)', 'farid');
    await press('Hand over');
    expect(screen.getByText('Enter a full email address.')).toBeTruthy();
    expect(changes()).toEqual([]);
    await type('Email (optional)', '');
    await press('1 year');
    // Optional, so a second tap takes a mistaken choice back.
    const male = () => screen.getByRole('radio', { name: 'Male' });
    await fireEvent.press(male());
    expect(male()).toBeChecked();
    await fireEvent.press(male());
    expect(male()).not.toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Female' }));
    const button = screen.getByRole('button', { name: 'Hand over' });
    await act(async () => {
      fireEvent.press(button);
      fireEvent.press(button);
    });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/access/manage/new1'));
    expect(changes()).toEqual([
      {
        action: 'createForPerson',
        name: 'Farid Example',
        fobNumber: '88',
        gender: 'female',
        expiresAt: '2027-12-24',
      },
    ]);
  });

  it('shows a held number on the field', async () => {
    server({
      change: () => {
        throw refused('fob-held');
      },
    });
    await show(<HandOverScreen />);
    await screen.findByLabelText('Name');
    await type('Name', 'Farid Example');
    await type('Fob number', '42');
    await press('Hand over');
    expect(await found('That fob number is already in use, or it was lost.')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe('managers', () => {
  const lead = {
    email: 'bilal@example.com',
    name: 'Bilal Example',
    role: 'lead',
    areas: ['fobs', 'maintenance', 'spaces', 'volunteers', 'feedback'],
    by: null,
    at: null,
    isYou: true,
  };
  const sam = {
    email: 'sam@example.com',
    name: 'Sam Example',
    role: 'manager',
    areas: ['fobs'],
    by: 'Bilal Example',
    at: ago(2),
    isYou: false,
  };
  const answer = (canEdit = true, change?: (sent: Sent) => unknown) => {
    let current: object = { managers: [lead, sam], canEdit };
    mockCall.mockImplementation(async (_: string, sent: Sent) => {
      if (sent.action !== 'managers' && change) current = (await change(sent)) as object;
      return current;
    });
  };
  const sent = () =>
    mockCall.mock.calls.map(([, s]) => s as Sent).filter((s) => s.action !== 'managers');

  it('opens from the list of requests', async () => {
    await show(<ListScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Managers' }));
    expect(router.push).toHaveBeenCalledWith('/access/manage/managers');
  });

  it('adds someone by email and says what they do next', async () => {
    const kim = { ...sam, email: 'kim@example.com', name: 'Kim Example' };
    answer(true, () => ({ managers: [lead, sam, kim], canEdit: true }));
    await show(<ManagersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Add a manager' }));
    await press('Add manager');
    expect(await found('Enter their name.')).toBeTruthy();
    expect(screen.getByText('Enter a full email address.')).toBeTruthy();
    expect(sent()).toEqual([]);
    await type('Name', 'Kim Example');
    await type('Email', ' Kim@Example.com ');
    await press('Add manager');
    expect(await found(/sign in with Google as kim@example.com/)).toBeTruthy();
    expect(sent()).toEqual([
      {
        action: 'saveManager',
        name: 'Kim Example',
        email: 'kim@example.com',
        role: 'manager',
        areas: ['fobs'],
      },
    ]);
    expect(screen.getByText('Kim Example')).toBeTruthy();
  });

  it('does not add someone who is already listed', async () => {
    answer();
    await show(<ManagersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Add a manager' }));
    await type('Name', 'Sam');
    await type('Email', 'SAM@example.com');
    await press('Add manager');
    expect(await found('They\u2019re already on the list above.')).toBeTruthy();
    expect(sent()).toEqual([]);
    // Their row opens, so what they look after now is in view.
    expect(screen.getByRole('button', { name: 'Save areas' })).toBeTruthy();
  });

  const toggle = (name: string, on: boolean) =>
    fireEvent(screen.getByRole('switch', { name }), 'valueChange', on);
  const chosen = () =>
    screen
      .getAllByRole('switch')
      .filter((s) => s.props.value)
      .map((s) => s.props.accessibilityLabel);

  it('shows what each person looks after', async () => {
    mockCall.mockResolvedValue({
      managers: [lead, { ...sam, areas: ['fobs', 'maintenance'] }],
      canEdit: false,
    });
    await show(<ManagersScreen />);
    expect(await found('Everything')).toBeTruthy();
    expect(screen.getByText('Key fobs, Maintenance')).toBeTruthy();
  });

  it('starts a new manager on key fobs, and sends the areas chosen', async () => {
    answer(true, () => ({ managers: [lead, sam], canEdit: true }));
    await show(<ManagersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Add a manager' }));
    expect(screen.getAllByRole('switch')).toHaveLength(10);
    expect(chosen()).toEqual(['Key fobs']);
    await type('Name', 'Kim Example');
    await type('Email', 'kim@example.com');
    await toggle('Key fobs', false);
    await press('Add manager');
    expect(await found('Choose at least one area.')).toBeTruthy();
    expect(sent()).toEqual([]);
    await toggle('Spaces and events', true);
    await toggle('Feedback', true);
    await press('Add manager');
    await waitFor(() =>
      expect(sent()).toEqual([expect.objectContaining({ areas: ['spaces', 'feedback'] })]),
    );
  });

  it('asks for no areas for a new lead', async () => {
    answer(true, () => ({ managers: [lead, sam], canEdit: true }));
    await show(<ManagersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Add a manager' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Lead' }));
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByText('Leads can do everything and choose managers')).toBeTruthy();
    await type('Name', 'Kim Example');
    await type('Email', 'kim@example.com');
    await press('Add manager');
    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]).not.toHaveProperty('areas');
  });

  it('changes the areas of a manager, starting from what they have', async () => {
    const both = { ...sam, areas: ['fobs', 'volunteers'] };
    let current = { managers: [lead, both], canEdit: true };
    mockCall.mockImplementation(async (_: string, s: Sent) => {
      if (s.action !== 'managers') {
        current = { managers: [lead, { ...sam, areas: ['volunteers'] }], canEdit: true };
      }
      return current;
    });
    await show(<ManagersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: /Sam Example/ }));
    expect(chosen()).toEqual(['Key fobs', 'Volunteers']);
    await toggle('Volunteers', false);
    await toggle('Key fobs', false);
    await press('Save areas');
    expect(screen.getByText('Choose at least one area.')).toBeTruthy();
    expect(sent()).toEqual([]);
    await toggle('Volunteers', true);
    await press('Save areas');
    expect(await found('Volunteers')).toBeTruthy();
    expect(sent()).toEqual([
      {
        action: 'saveManager',
        email: 'sam@example.com',
        name: 'Sam Example',
        role: 'manager',
        areas: ['volunteers'],
      },
    ]);
  });

  it('asks which areas when a lead becomes a manager', async () => {
    const other = { ...sam, role: 'lead', areas: lead.areas };
    mockCall.mockResolvedValue({ managers: [lead, other], canEdit: true });
    await show(<ManagersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: /Sam Example/ }));
    expect(screen.getByText('Leads can do everything and choose managers')).toBeTruthy();
    await press('Make manager');
    expect(chosen()).toHaveLength(5);
    expect(sent()).toEqual([]);
    await press('Save as manager');
    await waitFor(() =>
      expect(sent()).toEqual([expect.objectContaining({ role: 'manager', areas: lead.areas })]),
    );
  });

  it('removes someone only after asking', async () => {
    answer(true, () => ({ managers: [lead], canEdit: true }));
    await show(<ManagersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: /Sam Example/ }));
    expect(screen.getByText('Added by Bilal Example, Dec 22')).toBeTruthy();
    await press('Remove');
    expect(await found('Remove Sam Example?')).toBeTruthy();
    expect(sent()).toEqual([]);
    await press('Remove');
    await waitFor(() => expect(screen.queryByText('sam@example.com')).toBeNull());
    expect(sent()).toEqual([{ action: 'removeManager', email: 'sam@example.com' }]);
  });

  it('makes someone a lead', async () => {
    answer(true, () => ({ managers: [lead, { ...sam, role: 'lead' }], canEdit: true }));
    await show(<ManagersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: /Sam Example/ }));
    await press('Make lead');
    await waitFor(() => expect(screen.getAllByText('Lead')).toHaveLength(2));
    expect(sent()).toEqual([
      { action: 'saveManager', email: 'sam@example.com', name: 'Sam Example', role: 'lead' },
    ]);
  });

  it('offers no changes to your own row, or to a plain manager', async () => {
    answer();
    const { unmount } = await show(<ManagersScreen />);
    expect(await found('Bilal Example (you)')).toBeTruthy();
    expect(screen.getAllByText('From the portal')).toHaveLength(1); // Bilal, not Sam
    expect(screen.queryByRole('button', { name: /Bilal Example/ })).toBeNull();
    await unmount();
    answer(false);
    await show(<ManagersScreen />);
    expect(await found(/Ask a lead/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Sam Example/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add a manager' })).toBeNull();
  });

  it('says why a change was refused', async () => {
    answer(true, () => {
      throw refused('not-lead');
    });
    await show(<ManagersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: /Sam Example/ }));
    await press('Make lead');
    expect(await found('Only a lead can change who the managers are.')).toBeTruthy();
  });
});
