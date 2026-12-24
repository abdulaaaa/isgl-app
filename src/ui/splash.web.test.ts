import { hideSplash } from './splash.web';

describe('web splash', () => {
  const original = globalThis.document;
  afterEach(() => {
    globalThis.document = original;
    jest.useRealTimers();
  });

  it('fades the loading screen out, then removes it', () => {
    jest.useFakeTimers();
    const el = { classList: { add: jest.fn() }, remove: jest.fn() };
    globalThis.document = { getElementById: () => el } as unknown as Document;
    hideSplash();
    expect(el.classList.add).toHaveBeenCalledWith('done');
    expect(el.remove).not.toHaveBeenCalled();
    jest.runAllTimers();
    expect(el.remove).toHaveBeenCalledTimes(1);
  });

  it('does nothing when it is already gone', () => {
    globalThis.document = { getElementById: () => null } as unknown as Document;
    expect(hideSplash).not.toThrow();
  });
});
