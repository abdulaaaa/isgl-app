import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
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
  NOW,
  space,
  volunteer,
} from './fixtures.testutil';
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

const SCREENS = [['list', <ListScreen key="l" />]] as const;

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
    await press('Go to Access');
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
