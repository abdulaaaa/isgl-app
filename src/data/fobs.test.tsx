import { act, renderHook, waitFor } from '@testing-library/react-native';

import { FOB_ERRORS } from '../../shared/fobs';
import type { AuthState } from '../auth';
import {
  fobErrorMessage,
  useAdminAction,
  useAdminDetail,
  useAdminList,
  useAdminRefresh,
  useMemberAction,
  useMemberHome,
  viewVisitorPin,
} from './fobs';
import { fakeSource, wrapper } from './testUtils';
import { appStorage } from '../state/storage';

let mockAuth: AuthState;
const mockCall = jest.fn();
const mockSignedOut = new Set<() => void>();
jest.mock('../auth', () => ({
  useAuth: () => mockAuth,
  callFunction: (...args: unknown[]) => mockCall(...args),
  onSignedOut: (cb: () => void) => {
    mockSignedOut.add(cb);
    return () => mockSignedOut.delete(cb);
  },
}));

const user = { uid: 'u1', email: 'amina@example.com', emailVerified: true, name: 'Amina Example' };
const home = {
  requests: [],
  isManager: false,
  managerAreas: [],
  profile: { name: 'Amina Example', phone: '', gender: null },
};
const refused = (reason: string) => Object.assign(new Error('x'), { details: { reason } });
const calls = (action: string) => mockCall.mock.calls.filter(([, a]) => a.action === action).length;

beforeEach(() => {
  mockAuth = { status: 'signedIn', user };
  mockCall.mockReset().mockResolvedValue(home);
  mockSignedOut.clear();
});

const render = async <T,>(hook: () => T) => {
  const { W, client } = wrapper(fakeSource({}));
  return { ...(await renderHook(hook, { wrapper: W })), client };
};

it.each(['loading', 'signedOut'] as const)('asks for nothing while %s', async (status) => {
  mockAuth = { status };
  const { result } = await render(useMemberHome);
  expect(result.current.fetchStatus).toBe('idle');
  expect(mockCall).not.toHaveBeenCalled();
});

it('loads the home reply and never saves it on the device', async () => {
  const { result } = await render(useMemberHome);
  await waitFor(() => expect(result.current.data).toEqual(home));
  await act(() => new Promise((r) => setTimeout(r, 20)));
  expect(appStorage.getString('query-cache') ?? '').not.toMatch(/Amina|fobs/);
});

it('does not repeat a refused call, but tries a failed one once more', async () => {
  mockCall.mockRejectedValue(refused('unverified-email'));
  const a = await render(useMemberHome);
  await waitFor(() => expect(a.result.current.isError).toBe(true));
  expect(mockCall).toHaveBeenCalledTimes(1);

  mockCall.mockReset().mockRejectedValue(new Error('offline'));
  const b = await render(useMemberHome);
  await waitFor(() => expect(b.result.current.isError).toBe(true));
  expect(mockCall).toHaveBeenCalledTimes(2);
});

it('re-reads home after a change', async () => {
  const { result } = await render(() => ({ home: useMemberHome(), act: useMemberAction() }));
  await waitFor(() => expect(result.current.home.isSuccess).toBe(true));
  await act(() => result.current.act.mutateAsync({ action: 'cancelRequest', requestId: 'r1' }));
  expect(calls('home')).toBe(2);
});

it('forgets everything on sign-out', async () => {
  const { result, client } = await render(useMemberHome);
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  await act(async () => mockSignedOut.forEach((cb) => cb()));
  expect(
    JSON.stringify(
      client
        .getQueryCache()
        .getAll()
        .map((q) => q.state.data),
    ),
  ).not.toMatch(/Amina/);
});

it('keeps the door PIN out of every cache', async () => {
  // Letters, because the saved times are long numbers that can contain any four digits.
  const { client } = await render(useMemberHome);
  mockCall.mockResolvedValue({ pin: 'door-pin', validUntil: 1 });
  await expect(viewVisitorPin('r1')).resolves.toMatchObject({ pin: 'door-pin' });
  const cached = [...client.getQueryCache().getAll(), ...client.getMutationCache().getAll()];
  expect(JSON.stringify(cached.map((c) => c.state))).not.toMatch(/door-pin/);
});

it('shows the reply of a manager change at once and re-reads only the lists', async () => {
  const detail = (status: string) => ({ row: { request: { id: 'r1', status } } });
  mockCall.mockImplementation(async (_, a) =>
    a.action === 'list' ? { requests: [] } : detail(a.action === 'detail' ? 'pending' : 'ready'),
  );
  const { result } = await render(() => ({
    detail: useAdminDetail('r1'),
    list: useAdminList('requests'),
    act: useAdminAction(),
  }));
  await waitFor(() =>
    expect(result.current.detail.isSuccess && result.current.list.isSuccess).toBe(true),
  );
  await act(() =>
    result.current.act.mutateAsync({ action: 'approve', requestId: 'r1', fobNumber: '42' }),
  );
  await waitFor(() => expect(result.current.detail.data).toEqual(detail('ready')));
  await waitFor(() => expect(calls('list')).toBe(2));
  expect(calls('detail')).toBe(1);
});

it('refreshing a list asks for a new look in the portal and reads the other list again', async () => {
  const reply = { requests: [], fobs: [], nextCursor: null };
  mockCall.mockResolvedValue(reply);
  const { result } = await render(() => ({
    requests: useAdminList('requests'),
    fobs: useAdminList('fobs'),
    refresh: useAdminRefresh(),
  }));
  await waitFor(() =>
    expect(result.current.requests.isSuccess && result.current.fobs.isSuccess).toBe(true),
  );
  mockCall.mockClear();
  await act(() => result.current.refresh.mutateAsync('fobs'));
  expect(mockCall.mock.calls.map(([, action]) => action)).toEqual([
    { action: 'list', view: 'fobs', refresh: true },
    expect.objectContaining({ action: 'list', view: 'requests' }),
  ]);
});

it('has plain words for every refusal and for a lost connection', () => {
  for (const reason of FOB_ERRORS) {
    expect(fobErrorMessage(refused(reason))).not.toMatch(/connection|undefined/);
  }
  expect(fobErrorMessage(new Error('internal'))).toMatch(/connection/);
});
