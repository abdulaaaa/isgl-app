import { Platform, Share } from 'react-native';

import { shareText } from './shareText';

const os = Platform.OS;
const set = (key: string, value: unknown) =>
  Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
const original = { navigator: globalThis.navigator, matchMedia: globalThis.matchMedia };

function web(touch: boolean, share?: jest.Mock) {
  Platform.OS = 'web';
  const writeText = jest.fn(async () => undefined);
  set('navigator', { share, clipboard: { writeText } });
  set('matchMedia', () => ({ matches: touch }));
  return writeText;
}
afterEach(() => {
  Platform.OS = os;
  set('navigator', original.navigator);
  set('matchMedia', original.matchMedia);
  jest.restoreAllMocks();
});

describe('shareText', () => {
  it('opens the share menu on a phone', async () => {
    const share = jest.fn(async () => undefined);
    const writeText = web(true, share);
    await expect(shareText('hi')).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith({ text: 'hi' });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies on a computer', async () => {
    const share = jest.fn();
    const writeText = web(false, share);
    await expect(shareText('hi')).resolves.toBe('copied');
    expect(writeText).toHaveBeenCalledWith('hi');
    expect(share).not.toHaveBeenCalled();
  });

  it('copies when the menu is refused, but not when the person closes it', async () => {
    const fail = (name: string) =>
      jest.fn(async () => Promise.reject(Object.assign(new Error(name), { name })));
    const refused = web(true, fail('NotAllowedError'));
    await expect(shareText('hi')).resolves.toBe('copied');
    expect(refused).toHaveBeenCalled();
    const closed = web(true, fail('AbortError'));
    await expect(shareText('hi')).resolves.toBe('shared');
    expect(closed).not.toHaveBeenCalled();
  });

  it('uses the app\u2019s own share menu in the phone app', async () => {
    const native = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await expect(shareText('hi')).resolves.toBe('shared');
    expect(native).toHaveBeenCalledWith({ message: 'hi' });
  });
});
