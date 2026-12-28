import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { light } from '../theme';
import { forgetSky, LazySky } from './LazySky.web';
import { reanimatedSpies } from './testMocks';

const mockLoad = jest.fn<Promise<void>, [{ locateFile: (file: string) => string }]>();
const mockGetSky = jest.fn();

jest.mock('./skyChunks', () => ({
  importSkia: async () => ({
    LoadSkiaWeb: (opts: { locateFile: (file: string) => string }) => mockLoad(opts),
    getSky: () => {
      mockGetSky();
      return 'SkiaSky';
    },
  }),
}));

const sky = () => (
  <LazySky state={{} as never} palette={light} width={390} height={260} weather={null} />
);
const gradient = () => StyleSheet.flatten(screen.getByTestId('sky-gradient').props.style);
const fades = () =>
  screen
    .getAllByTestId('sky-skia')
    .map((el) => StyleSheet.flatten(el.props.style)?.animationDuration ?? null);
const json = () => JSON.stringify(screen.toJSON());

/** Lets the first paint happen and the load chain that follows it settle. */
const afterFirstPaint = () => act(() => jest.advanceTimersByTimeAsync(100));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  reanimatedSpies.reducedMotion = false;
  forgetSky();
});
afterEach(() => jest.useRealTimers());

describe('<LazySky> on web', () => {
  it('draws the sky colours as a CSS gradient before Skia is asked for', async () => {
    mockLoad.mockReturnValue(new Promise(() => {}));
    const { unmount } = await render(sky());
    expect(gradient()).toMatchObject({
      backgroundImage: `linear-gradient(${light.skyTop}, ${light.skyBottom})`,
      width: 390,
      height: 260,
    });
    expect(mockLoad).not.toHaveBeenCalled();
    expect(json()).not.toContain('SkiaSky');
    await unmount();
    await afterFirstPaint();
    expect(mockLoad).not.toHaveBeenCalled();
  });

  it('keeps the gradient when CanvasKit fails to load, and tries again next time', async () => {
    mockLoad.mockRejectedValueOnce(new Error('no wasm')).mockResolvedValue();
    await render(sky());
    await afterFirstPaint();
    expect(mockLoad).toHaveBeenCalledTimes(1);
    expect(gradient().backgroundImage).toContain(light.skyTop);
    expect(mockGetSky).not.toHaveBeenCalled();
    expect(json()).not.toContain('SkiaSky');

    await render(sky());
    await afterFirstPaint();
    expect(json()).toContain('SkiaSky');
  });

  it('loads once for several skies, then fades Skia in over the gradient', async () => {
    let ready = () => {};
    mockLoad.mockReturnValue(new Promise<void>((resolve) => (ready = resolve)));
    const gone = await render(sky());
    await render(
      <>
        {sky()}
        {sky()}
      </>,
    );
    await afterFirstPaint();
    expect(mockLoad).toHaveBeenCalledTimes(1);
    expect(mockLoad.mock.calls[0]![0].locateFile('canvaskit.wasm')).toBe('/canvaskit.wasm');
    // The Skia module must not be evaluated until CanvasKit is there.
    expect(mockGetSky).not.toHaveBeenCalled();
    await gone.unmount();

    await act(async () => ready());
    await afterFirstPaint();
    expect(mockGetSky).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(screen.toJSON()).match(/SkiaSky/g)).toHaveLength(2);
    expect(screen.getAllByTestId('sky-gradient')).toHaveLength(2);
    expect(fades()).toEqual(['450ms', '450ms']);
  });

  it('shows Skia straight away once loaded, without fading', async () => {
    mockLoad.mockResolvedValue();
    await render(sky());
    await afterFirstPaint();
    jest.clearAllMocks();

    await render(sky());
    expect(json()).toContain('SkiaSky');
    expect(mockLoad).not.toHaveBeenCalled();
    expect(fades()).toEqual([null]);
  });

  it('does not fade when reduced motion is on', async () => {
    reanimatedSpies.reducedMotion = true;
    mockLoad.mockResolvedValue();
    await render(sky());
    await afterFirstPaint();
    expect(json()).toContain('SkiaSky');
    expect(fades()).toEqual([null]);
  });
});
