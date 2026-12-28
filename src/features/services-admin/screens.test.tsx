import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import type { ServiceDetailReply, ServiceRow } from '../../../shared/serviceReplies';
import type { ServiceKind } from '../../../shared/services';
import type { AuthState } from '../../auth';
import { makeWrap } from '../day/screenTestUtil.testutil';
import {
  ago,
  detail,
  event,
  friday,
  general,
  maintenance,
  nikah,
  NOW,
  space,
  volunteer,
} from './fixtures.testutil';
import DetailScreen from './DetailScreen';
import ListScreen from './ListScreen';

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

type Sent = { action: string; kind?: ServiceKind } & Record<string, unknown>;

/** Answers like the serviceAdmin function; `change` handles everything that is not a read. */
function server({
  kinds = [
    { kind: 'maintenance', open: 2 },
    { kind: 'space', open: 1 },
  ] as { kind: ServiceKind; open: number }[],
  requests = [maintenance()] as ServiceRow[],
  record = detail(),
  change,
}: {
  kinds?: { kind: ServiceKind; open: number }[];
  requests?: ServiceRow[];
  record?: ServiceDetailReply;
  change?: (sent: Sent) => ServiceDetailReply | Promise<ServiceDetailReply>;
} = {}) {
  let current = record;
  mockCall.mockImplementation(async (_: string, sent: Sent) => {
    if (sent.action === 'overview') return { kinds };
    if (sent.action === 'list') return { requests: requests.filter((r) => r.kind === sent.kind) };
    if (sent.action === 'photo') return { photo: 'aGVsbG8=' };
    if (sent.action === 'detail') return current;
    if (change) current = await change(sent);
    return current;
  });
}

const sentTo = (...actions: string[]) =>
  mockCall.mock.calls.map(([, s]) => s as Sent).filter((s) => actions.includes(s.action));
/** Everything sent that changes something. */
const changes = () =>
  mockCall.mock.calls
    .map(([, s]) => s as Sent)
    .filter((s) => !['overview', 'list', 'detail', 'photo'].includes(s.action));

const show = (ui: React.ReactElement) => render(ui, { wrapper: makeWrap() });
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);
const found = (text: string | RegExp) => screen.findByText(text);
const button = (name: string | RegExp) => screen.queryByRole('button', { name });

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
  jest.mocked(router.setParams).mockClear();
  server();
});
afterEach(() => jest.useRealTimers());

const SCREENS = [
  ['list', <ListScreen key="l" />],
  ['detail', <DetailScreen key="d" requestId="r1" />],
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

  it('shows only a message to someone who is refused', async () => {
    mockCall.mockRejectedValue(refused('not-manager'));
    await show(ui);
    expect(await found('Only the managers who handle these can open this page.')).toBeTruthy();
    expect(screen.queryByLabelText('Search')).toBeNull();
    expect(screen.queryByText(/Kitchen/)).toBeNull();
  });
});

describe('list', () => {
  it('opens all bookings above the space requests, from the button or an old link', async () => {
    const answer = mockCall.getMockImplementation()!;
    mockCall.mockImplementation(async (name: string, sent: Sent & { month?: string }) =>
      sent.month ? { bookings: [], portalChecked: true } : answer(name, sent),
    );
    mockParams = { kind: 'space' };
    await show(<ListScreen />);
    await waitFor(() => expect(button('See all bookings')).toBeCollapsed());
    await press('See all bookings');
    expect(await found('Nothing booked.')).toBeTruthy();
    await press('Hide all bookings');
    expect(screen.queryByText('Nothing booked.')).toBeNull();
    // The link is followed while the page is showing.
    await act(async () => router.setParams({ bookings: 'open' }));
    expect(await found('Nothing booked.')).toBeTruthy();
  });

  it('opens on what is waiting, and puts the empty kinds away when there are many', async () => {
    const quiet = ['maintenance', 'space', 'volunteer', 'friday', 'general'] as const;
    server({
      kinds: [...quiet.map((kind) => ({ kind, open: 0 })), { kind: 'nikah', open: 1 }],
      requests: [nikah()],
    });
    await show(<ListScreen />);
    expect(await screen.findByRole('button', { name: 'Nikah, 1' })).toBeSelected();
    expect(screen.queryByRole('button', { name: 'Spaces, 0' })).toBeNull();
    await press('All kinds');
    expect(screen.getByRole('button', { name: 'Spaces, 0' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'All kinds' })).toBeNull();
  });

  it('offers only the kinds this manager handles, with open counts', async () => {
    await show(<ListScreen />);
    expect(await found('Kitchen sink')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Maintenance, 2' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Spaces, 1' })).toBeTruthy();
    for (const name of [/Volunteers/, /Friday/, /General/]) expect(button(name)).toBeNull();
    await press('Spaces, 1');
    expect(router.setParams).toHaveBeenCalledWith({ kind: 'space' });
  });

  it('has no chooser for one kind, and ignores a kind that is not theirs', async () => {
    mockParams = { kind: 'maintenance' };
    server({ kinds: [{ kind: 'volunteer', open: 1 }], requests: [volunteer()] });
    await show(<ListScreen />);
    expect(await found('Amina Example')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Volunteers' })).toBeTruthy();
    expect(button(/Volunteers/)).toBeNull();
    expect(sentTo('list').map((s) => s.kind)).toEqual(['volunteer']);
  });

  it('shows open reports with safety first and keeps finished ones folded away', async () => {
    server({
      requests: [
        maintenance({ id: 'a', location: 'Front door', createdAt: ago(1) }),
        maintenance({ id: 'b', location: 'Stairs', urgency: 'safety', createdAt: ago(5) }),
        maintenance({ id: 'c', location: 'Old heater', status: 'fixed' }),
      ],
    });
    await show(<ListScreen />);
    await found('Front door');
    const titles = screen.getAllByTestId('request-title').map((t) => t.props.children);
    expect(titles).toEqual(['Stairs', 'Front door']);
    expect(screen.getByText('Safety concern')).toBeTruthy();
    expect(screen.queryByText('Old heater')).toBeNull();
    await press('Earlier, 1');
    expect(screen.getByText('Old heater')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^Stairs/ }));
    expect(router.push).toHaveBeenCalledWith('/access/manage-services/b');
  });

  it('marks pending spaces whose date has passed', async () => {
    mockParams = { kind: 'space' };
    server({
      requests: [
        space({ id: 'b', date: '2026-12-30' }),
        space({ id: 'a', date: '2026-12-20', space: 'lawn' }),
      ],
    });
    await show(<ListScreen />);
    await found(/Outdoor lawn/);
    const titles = screen.getAllByTestId('request-title').map((t) => t.props.children);
    expect(titles[0]).toMatch(/^Outdoor lawn \u00b7 Dec 20/);
    expect(screen.getByText('Date passed')).toBeTruthy();
  });

  it('searches names and details, finished ones too', async () => {
    server({
      requests: [
        maintenance({ id: 'a', location: 'Front door' }),
        maintenance({ id: 'c', location: 'Old heater', status: 'fixed', name: 'Celia Example' }),
      ],
    });
    await show(<ListScreen />);
    await found('Front door');
    await type('Search', 'celia');
    expect(screen.getByText('Old heater')).toBeTruthy();
    expect(screen.queryByText('Front door')).toBeNull();
    await type('Search', 'zzz');
    expect(screen.getByText('No match for \u201Czzz\u201D')).toBeTruthy();
    await press('Clear');
    expect(screen.getByText('Front door')).toBeTruthy();
  });

  it('says when nothing needs doing', async () => {
    server({ requests: [] });
    await show(<ListScreen />);
    expect(await found('Nothing needs doing.')).toBeTruthy();
  });

  it('offers to try again when loading fails', async () => {
    mockCall.mockRejectedValue(new Error('offline'));
    await show(<ListScreen />);
    expect(await found('The list couldn\u2019t be loaded')).toBeTruthy();
    server();
    await press('Try again');
    expect(await found('Kitchen sink')).toBeTruthy();
  });
});

const open = () => show(<DetailScreen requestId="r1" />);
const serve = (request: ServiceRow, patch: Partial<ServiceDetailReply> = {}) =>
  server({ record: detail(request, patch) });
const ready = (name: string) => screen.findByRole('button', { name });
const emailSwitch = () => screen.getByRole('switch', { name: 'Email them' });
const booking = (patch: Partial<ServiceDetailReply['sameDay'][number]> = {}) => ({
  source: 'portal' as const,
  space: 'kitchen' as const,
  place: 'Kitchen',
  title: 'Cooking class',
  start: '17:00',
  end: '19:00',
  clashes: true,
  ...patch,
});

describe('details', () => {
  it('shows the answers with labels, and marks an unverified email', async () => {
    serve(maintenance({ urgency: 'safety', emailVerified: false }));
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await open();
    expect(await found('Plumbing')).toBeTruthy();
    expect(screen.getByText(maintenance().details)).toBeTruthy();
    expect(screen.getAllByText('Safety concern').length).toBeGreaterThan(0);
    expect(screen.getByText('Email \u00b7 Not verified')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Call 765-555-0101' }));
    await fireEvent.press(screen.getByRole('link', { name: 'Email amina@example.com' }));
    expect(openURL.mock.calls).toEqual([['tel:7655550101'], ['mailto:amina@example.com']]);
  });

  it('shows feedback without a name as anonymous', async () => {
    serve(friday({ name: '', email: '', phone: '', emailVerified: false }));
    await open();
    expect(await found('Anonymous')).toBeTruthy();
    expect(screen.getByText('Needs improvement')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    await press('Close');
    expect(
      screen.getByText('They didn\u2019t give an email address, so they can\u2019t be emailed.'),
    ).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
    await press('Confirm close');
    await waitFor(() =>
      expect(changes()).toEqual([
        { action: 'setStatus', requestId: 'r1', status: 'closed', emailThem: false },
      ]),
    );
  });

  it('says when the person deleted their account, and offers no status change', async () => {
    serve(general({ name: '', email: '', phone: '', details: '', accountDeleted: true }));
    await open();
    expect(await found('Details removed')).toBeTruthy();
    expect(button('Start work')).toBeNull();
    expect(button('Close')).toBeNull();
  });

  it('lists what happened, newest first, and adds a note', async () => {
    const events = [
      event({ id: 'e2', type: 'moved', status: 'inProgress', actorUid: 'm1', actorName: 'Bilal' }),
      event(),
    ];
    server({
      record: detail(maintenance(), { events }),
      change: () =>
        detail(maintenance(), {
          events: [
            event({ id: 'e3', type: 'note', note: 'Part ordered', actorUid: 'm1' }),
            ...events,
          ],
        }),
    });
    await open();
    expect(await found('Bilal marked it in progress')).toBeTruthy();
    expect(screen.getByText('Only managers see notes.')).toBeTruthy();
    await press('Save note');
    expect(screen.getByText('Write the note first.')).toBeTruthy();
    await type('Add a note', 'Part ordered');
    await press('Save note');
    await waitFor(() => expect(screen.getByLabelText('Add a note').props.value).toBe(''));
    expect(screen.getByText('Part ordered')).toBeTruthy();
    expect(changes()).toEqual([{ action: 'addNote', requestId: 'r1', note: 'Part ordered' }]);
  });

  it('offers to try again when loading fails', async () => {
    mockCall.mockRejectedValue(refused('not-found'));
    await open();
    expect(await found(/couldn\u2019t find that/)).toBeTruthy();
    server();
    await press('Try again');
    expect(await found('Plumbing')).toBeTruthy();
  });
});

describe('photo', () => {
  it('is loaded only when asked, and removed only after asking', async () => {
    server({
      record: detail(maintenance({ hasPhoto: true })),
      change: () => detail(maintenance({ hasPhoto: false })),
    });
    await open();
    await ready('Show photo');
    expect(sentTo('photo')).toEqual([]);
    await press('Show photo');
    const image = await screen.findByLabelText('The photo they sent');
    expect(image.props.source).toEqual({ uri: 'data:image/jpeg;base64,aGVsbG8=' });
    await press('Remove photo');
    expect(changes()).toEqual([]);
    await press('Confirm remove');
    await waitFor(() => expect(button('Show photo')).toBeNull());
    expect(changes()).toEqual([{ action: 'removePhoto', requestId: 'r1' }]);
  });
});

describe('a task', () => {
  it('emails a proven address unless the manager says not to', async () => {
    server({ change: () => detail(maintenance({ status: 'fixed' })) });
    await open();
    await ready('Mark fixed');
    await press('Mark fixed');
    expect(emailSwitch().props.value).toBe(true);
    expect(changes()).toEqual([]);
    await type('Message to them (optional)', ' All done ');
    await press('Confirm mark fixed');
    expect(await ready('Reopen')).toBeTruthy();
    expect(changes()).toEqual([
      {
        action: 'setStatus',
        requestId: 'r1',
        status: 'fixed',
        message: 'All done',
        emailThem: true,
      },
    ]);
  });

  it('does not email a typed address unless the manager says so', async () => {
    serve(maintenance({ emailVerified: false }));
    await open();
    await ready('Start work');
    await press('Start work');
    expect(emailSwitch().props.value).toBe(false);
    expect(screen.getByText('They typed this address, so it may not be theirs')).toBeTruthy();
    await press('Confirm start work');
    await waitFor(() => expect(changes()[0]).toMatchObject({ emailThem: false }));
  });

  it('only offers Mark fixed for maintenance', async () => {
    serve(volunteer());
    await open();
    expect(await ready('Start work')).toBeTruthy();
    expect(button('Mark fixed')).toBeNull();
  });

  it('keeps what was typed after a failure, and sends once on a double tap', async () => {
    let fail: (e: Error) => void = () => undefined;
    server({ change: () => new Promise((_, reject) => (fail = reject)) });
    await open();
    await ready('Close');
    await press('Close');
    await type('Message to them (optional)', 'Thank you');
    const confirm = screen.getByRole('button', { name: 'Confirm close' });
    await fireEvent.press(confirm);
    await fireEvent.press(confirm);
    expect(changes()).toHaveLength(1);
    await act(async () => fail(new Error('offline')));
    expect(await found(/Check your connection and try again/)).toBeTruthy();
    expect(screen.getByLabelText('Message to them (optional)').props.value).toBe('Thank you');
  });
});

describe('a Nikah request', () => {
  it('shows the answers in words and declines only with a reason', async () => {
    serve(nikah());
    await open();
    expect(await found('We need the Imam\u2019s guidance')).toBeTruthy();
    expect(screen.getByText('2:00 PM')).toBeTruthy();
    expect(button('Mark fixed')).toBeNull();
    await press('Decline');
    await press('Confirm decline');
    expect(screen.getByText('Write a short reason.')).toBeTruthy();
    expect(changes()).toEqual([]);
    await press('Go back');
    await press('Approve');
    await press('Confirm approval');
    await waitFor(() =>
      expect(changes()).toMatchObject([
        { action: 'setStatus', requestId: 'r1', status: 'approved', emailThem: true },
      ]),
    );
  });

  it('can lose its details once finished, after a second tap', async () => {
    serve(nikah({ status: 'closed' }));
    await open();
    await ready('Remove their details');
    await press('Remove their details');
    expect(screen.getByText(/can\u2019t be undone/)).toBeTruthy();
    expect(changes()).toEqual([]);
    await press('Remove for good');
    await waitFor(() => expect(changes()).toEqual([{ action: 'erase', requestId: 'r1' }]));
  });
});

describe('a space request', () => {
  it('lists that day and will not approve over a clash', async () => {
    serve(space(), {
      sameDay: [booking(), booking({ source: 'app', place: 'Lobby', clashes: false })],
    });
    await open();
    expect(await found('Older portal')).toBeTruthy();
    expect(screen.getByText('From the app')).toBeTruthy();
    expect(screen.getByText('Clashes with this request')).toBeTruthy();
    expect(screen.getByText(/can\u2019t be approved/)).toBeTruthy();
    expect(button('Approve')).toBeNull();
    expect(button('Decline')).toBeTruthy();
  });

  it('warns when the older portal could not be read', async () => {
    serve(space(), { portalChecked: false });
    await open();
    expect(await found(/older portal\u2019s bookings could not be read/)).toBeTruthy();
  });

  it('says nothing about emailing when it is an event ISGL added', async () => {
    serve(space({ status: 'approved', name: 'ISGL', email: '', emailVerified: false }));
    await open();
    await ready('Cancel booking');
    await press('Cancel booking');
    expect(screen.getByLabelText('Reason')).toBeTruthy();
    expect(screen.queryByText(/email address|be emailed|They\u2019ll see this/)).toBeNull();
  });

  it('declines only with a message', async () => {
    serve(space());
    await open();
    await ready('Decline');
    await press('Decline');
    expect(screen.getByText(/They\u2019ll be emailed/)).toBeTruthy();
    await press('Confirm decline');
    expect(screen.getByText('Write a short reason.')).toBeTruthy();
    expect(changes()).toEqual([]);
    await type('Reason', 'The kitchen is being repaired');
    await press('Confirm decline');
    await waitFor(() =>
      expect(changes()).toEqual([
        { action: 'declineSpace', requestId: 'r1', message: 'The kitchen is being repaired' },
      ]),
    );
  });

  it('sends checkedByHand only after the manager says they checked', async () => {
    server({
      record: detail(space(), { portalChecked: false }),
      change: (sent) => {
        if (!sent.checkedByHand) throw refused('portal-unreadable');
        return detail(space({ status: 'approved' }));
      },
    });
    await open();
    await ready('Approve');
    await press('Approve');
    const label = 'I checked the older portal and the space is free';
    expect(screen.queryByRole('switch', { name: label })).toBeNull();
    await type('Message to them (optional)', 'Welcome');
    await press('Confirm approval');
    const checked = await screen.findByRole('switch', { name: label });
    expect(screen.getByLabelText('Message to them (optional)').props.value).toBe('Welcome');
    await fireEvent(checked, 'valueChange', true);
    await press('Confirm approval');
    expect(await ready('Cancel booking')).toBeTruthy();
    expect(changes()).toEqual([
      { action: 'approveSpace', requestId: 'r1', message: 'Welcome' },
      { action: 'approveSpace', requestId: 'r1', message: 'Welcome', checkedByHand: true },
    ]);
  });

  it('cancels an approved booking with a message', async () => {
    serve(space({ status: 'approved' }));
    await open();
    await ready('Cancel booking');
    await press('Cancel booking');
    await type('Reason', 'The hall is needed');
    await press('Confirm cancel booking');
    await waitFor(() =>
      expect(changes()).toEqual([
        { action: 'cancelSpaceFor', requestId: 'r1', message: 'The hall is needed' },
      ]),
    );
  });

  it('can only be declined once its time has started', async () => {
    serve(space({ date: '2026-12-24', start: '09:00' }));
    await open();
    expect(await ready('Decline')).toBeTruthy();
    expect(button('Approve')).toBeNull();
    expect(screen.getByText('Date passed')).toBeTruthy();
  });

  it('offers nothing for a booking that has started', async () => {
    serve(space({ status: 'approved', date: '2026-12-24', start: '09:00' }));
    await open();
    expect(await found('That day')).toBeTruthy();
    expect(button('Cancel booking')).toBeNull();
    expect(button('Decline')).toBeNull();
  });
});
