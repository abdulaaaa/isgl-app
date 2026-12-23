import { ensurePermission, type PermissionsApi } from './permissions';

const resp = (status: string, canAskAgain = true) => ({
  status,
  granted: status === 'granted',
  canAskAgain,
});

function api(current: ReturnType<typeof resp>, afterRequest = current): PermissionsApi {
  return {
    getPermissions: jest.fn(async () => current),
    requestPermissions: jest.fn(async () => afterRequest),
  };
}

describe('ensurePermission', () => {
  it('returns granted without prompting when already granted', async () => {
    const a = api(resp('granted'));
    expect(await ensurePermission(a)).toBe('granted');
    expect(a.requestPermissions).not.toHaveBeenCalled();
  });

  it('prompts when undetermined and returns the answer', async () => {
    const a = api(resp('undetermined'), resp('granted'));
    expect(await ensurePermission(a)).toBe('granted');
    expect(a.requestPermissions).toHaveBeenCalledTimes(1);
    const b = api(resp('undetermined'), resp('denied'));
    expect(await ensurePermission(b)).toBe('denied');
  });

  it('does not prompt again when the user cannot be asked', async () => {
    const a = api(resp('denied', false));
    expect(await ensurePermission(a)).toBe('denied');
    expect(a.requestPermissions).not.toHaveBeenCalled();
  });
});
