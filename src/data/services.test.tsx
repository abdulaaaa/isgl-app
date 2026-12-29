import { act, renderHook, waitFor } from '@testing-library/react-native';

import { SERVICE_ERRORS } from '../../shared/services';
import type { AuthState } from '../auth';
import { appStorage } from '../state/storage';
import {
  serviceErrorMessage,
  serviceErrorReason,
  useCancelSpace,
  useMyServices,
  useServiceChange,
  useServiceDetail,
  useServiceList,
  useServiceOverview,
  useServicePhoto,
  useSubmitService,
} from './services';
import { fakeSource, wrapper } from './testUtils';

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
const form = {
  kind: 'maintenance',
  details: 'The tap drips',
  name: 'Amina Example',
  location: 'Kitchen',
  urgency: 'normal',
} as const;
const mine = (status: string) => ({ requests: [{ id: 'r1', kind: 'general', status }] });
const detail = (hasPhoto: boolean) => ({
  request: { id: 'r1', kind: 'maintenance', hasPhoto },
  events: [],
  sameDay: [],
  portalChecked: true,
});
const refused = (reason: string) => Object.assign(new Error('x'), { details: { reason } });
const calls = (action: string) => mockCall.mock.calls.filter(([, a]) => a.action === action).length;

beforeEach(() => {
  mockAuth = { status: 'signedIn', user };
  mockCall.mockReset().mockResolvedValue(mine('closed'));
  mockSignedOut.clear();
});

const render = async <T,>(hook: () => T) => {
  const { W, client } = wrapper(fakeSource({}));
  return { ...(await renderHook(hook, { wrapper: W })), client };
};
const cached = (client: Awaited<ReturnType<typeof render>>['client']) =>
  JSON.stringify(
    client
      .getQueryCache()
      .getAll()
      .map((q) => [q.queryKey, q.state.data]),
  );

it.each(['loading', 'signedOut'] as const)('asks for no requests while %s', async (status) => {
  mockAuth = { status };
  const { result } = await render(useMyServices);
  expect(result.current.fetchStatus).toBe('idle');
  expect(mockCall).not.toHaveBeenCalled();
});

it('sends a request without signing in', async () => {
  mockAuth = { status: 'signedOut' };
  mockCall.mockResolvedValue({ tracked: false });
  const { result } = await render(useSubmitService);
  await act(async () => {
    await expect(result.current.mutateAsync(form)).resolves.toEqual({ tracked: false });
  });
  expect(mockCall).toHaveBeenCalledWith('serviceMember', {
    action: 'submit',
    form,
    key: expect.stringMatching(/^[A-Za-z0-9_-]{16,64}$/),
  });
  expect(mockCall).toHaveBeenCalledTimes(1);
});

it('sends the same key when trying the same form again, and a new one otherwise', async () => {
  const { result } = await render(useSubmitService);
  const send = async (f: Omit<typeof form, 'details'> & { details: string }) => {
    await act(async () => void (await result.current.mutateAsync(f).catch(() => {})));
    return (mockCall.mock.lastCall![1] as { key: string }).key;
  };
  mockCall.mockRejectedValue(new Error('offline'));
  const first = await send(form);
  expect(await send(form)).toBe(first);
  const changed = await send({ ...form, details: 'Something else' });
  expect(changed).not.toBe(first);
  mockCall.mockResolvedValue({ tracked: true });
  expect(await send({ ...form, details: 'Something else' })).toBe(changed);
  // It arrived, so the same words again are a new request.
  expect(await send({ ...form, details: 'Something else' })).not.toBe(changed);
});

it('re-reads my requests after sending one', async () => {
  const { result } = await render(() => ({ mine: useMyServices(), send: useSubmitService() }));
  await waitFor(() => expect(result.current.mine.isSuccess).toBe(true));
  await act(() => result.current.send.mutateAsync(form));
  expect(calls('mine')).toBe(2);
});

it('cancels a space request and re-reads mine', async () => {
  const { result } = await render(() => ({ mine: useMyServices(), cancel: useCancelSpace() }));
  await waitFor(() => expect(result.current.mine.isSuccess).toBe(true));
  await act(() => result.current.cancel.mutateAsync('r1'));
  expect(mockCall).toHaveBeenCalledWith('serviceMember', {
    action: 'cancelSpace',
    requestId: 'r1',
  });
  expect(calls('mine')).toBe(2);
});

describe('polling', () => {
  afterEach(() => jest.useRealTimers());

  it.each([
    ['pending', 2],
    ['new', 2],
    ['inProgress', 2],
    ['closed', 1],
    ['approved', 1],
  ])('with a %s request reads %i times in five minutes', async (status, times) => {
    jest.useFakeTimers();
    mockCall.mockResolvedValue(mine(status));
    const { result, unmount } = await render(useMyServices);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await act(() => jest.advanceTimersByTimeAsync(5 * 60_000 + 1000));
    expect(calls('mine')).toBe(times);
    await unmount();
  });
});

it('does not repeat a refused call, but tries a failed one once more', async () => {
  mockCall.mockRejectedValue(refused('not-manager'));
  const a = await render(() => useServiceOverview(true));
  await waitFor(() => expect(a.result.current.isError).toBe(true));
  expect(mockCall).toHaveBeenCalledTimes(1);

  mockCall.mockReset().mockRejectedValue(new Error('offline'));
  const b = await render(() => useServiceList('space'));
  await waitFor(() => expect(b.result.current.isError).toBe(true));
  expect(mockCall).toHaveBeenCalledTimes(2);
});

it('asks for nothing that was not wanted', async () => {
  await render(() => [
    useServiceOverview(false),
    useServiceDetail(''),
    useServicePhoto('r1', false),
  ]);
  expect(mockCall).not.toHaveBeenCalled();
});

it('keeps nothing on the device and forgets everything on sign-out', async () => {
  const { result, client } = await render(useMyServices);
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  await act(() => new Promise((r) => setTimeout(r, 20)));
  expect(appStorage.getString('query-cache') ?? '').not.toMatch(/services|r1/);
  expect(cached(client)).toMatch(/"services","u1".*r1/);
  await act(async () => mockSignedOut.forEach((cb) => cb()));
  expect(cached(client)).not.toMatch(/r1/);
});

it('never keeps a photo once it is off the screen', async () => {
  mockCall.mockResolvedValue({ photo: 'QUJD' });
  const { result, client, unmount } = await render(() => useServicePhoto('r1', true));
  await waitFor(() => expect(result.current.data).toEqual({ photo: 'QUJD' }));
  await unmount();
  await waitFor(() => expect(cached(client)).not.toMatch(/QUJD/));
});

it('shows the reply of a change at once and re-reads only the lists', async () => {
  mockCall.mockImplementation(async (_, a) => {
    if (a.action === 'list') return { requests: [] };
    if (a.action === 'overview') return { kinds: [] };
    return detail(a.action === 'detail');
  });
  const { result } = await render(() => ({
    detail: useServiceDetail('r1'),
    list: useServiceList('maintenance'),
    overview: useServiceOverview(true),
    change: useServiceChange(),
  }));
  await waitFor(() =>
    expect(
      result.current.detail.isSuccess &&
        result.current.list.isSuccess &&
        result.current.overview.isSuccess,
    ).toBe(true),
  );
  await act(() =>
    result.current.change.mutateAsync({ action: 'addNote', requestId: 'r1', note: 'Called' }),
  );
  await waitFor(() => expect(result.current.detail.data).toEqual(detail(false)));
  await waitFor(() => expect(calls('list')).toBe(2));
  expect(calls('overview')).toBe(2);
  expect(calls('detail')).toBe(1);
});

it('drops the photo when it is removed', async () => {
  let gone = false;
  mockCall.mockImplementation(async (_, a) => {
    if (a.action === 'photo') {
      if (gone) throw refused('not-found');
      return { photo: 'QUJD' };
    }
    gone = true;
    return detail(false);
  });
  const { result, client } = await render(() => ({
    photo: useServicePhoto('r1', true),
    change: useServiceChange(),
  }));
  await waitFor(() => expect(result.current.photo.isSuccess).toBe(true));
  await act(() => result.current.change.mutateAsync({ action: 'removePhoto', requestId: 'r1' }));
  expect(cached(client)).not.toMatch(/QUJD/);
});

it('reads the detail again when a change is refused', async () => {
  mockCall.mockImplementation(async (_, a) => {
    if (a.action === 'detail') return detail(true);
    throw refused('wrong-status');
  });
  const { result } = await render(() => ({
    detail: useServiceDetail('r1'),
    change: useServiceChange(),
  }));
  await waitFor(() => expect(result.current.detail.isSuccess).toBe(true));
  await act(async () => {
    await expect(
      result.current.change.mutateAsync({ action: 'approveSpace', requestId: 'r1' }),
    ).rejects.toThrow();
  });
  await waitFor(() => expect(calls('detail')).toBe(2));
});

it('has plain words for every refusal and for a lost connection', () => {
  for (const reason of SERVICE_ERRORS) {
    expect(serviceErrorReason(refused(reason))).toBe(reason);
    expect(serviceErrorMessage(refused(reason))).not.toMatch(/connection|undefined/);
  }
  expect(serviceErrorReason(new Error('internal'))).toBeNull();
  expect(serviceErrorMessage(new Error('internal'))).toMatch(/connection/);
  expect(serviceErrorMessage({ code: 'functions/invalid-argument' })).toMatch(/form/);
});
