/**
 * Test-only doubles for Skia and Reanimated. Skia draws nothing in Jest and
 * Reanimated needs a native runtime, so both are replaced by light fakes that
 * keep the element tree inspectable and the animation calls spy-able.
 */
import { createElement, useRef, type ReactNode } from 'react';

type Props = Record<string, unknown> & { children?: ReactNode };

const host = (name: string) =>
  function SkiaHost({ children, ...rest }: Props) {
    return createElement(name, rest, children);
  };

export function skiaMock() {
  return {
    Canvas: host('SkiaCanvas'),
    Group: host('SkiaGroup'),
    Circle: host('SkiaCircle'),
    Oval: host('SkiaOval'),
    Rect: host('SkiaRect'),
    Path: host('SkiaPath'),
    LinearGradient: host('SkiaLinearGradient'),
    RadialGradient: host('SkiaRadialGradient'),
    Blur: host('SkiaBlur'),
    vec: (x = 0, y = x) => ({ x, y }),
    interpolateColors: (_v: number, _in: number[], out: string[]) => out[1] ?? out[0],
  };
}

export const reanimatedSpies = {
  withRepeat: jest.fn((anim: unknown) => anim),
  withTiming: jest.fn((to: number) => to),
  cancelAnimation: jest.fn(),
  reducedMotion: false,
};

export function reanimatedMock() {
  return {
    __esModule: true,
    useSharedValue: <T,>(init: T) => useRef({ value: init }).current,
    useDerivedValue: <T,>(fn: () => T) => ({ value: fn() }),
    useReducedMotion: () => reanimatedSpies.reducedMotion,
    withRepeat: (...a: Parameters<typeof reanimatedSpies.withRepeat>) =>
      reanimatedSpies.withRepeat(...a),
    withTiming: (...a: Parameters<typeof reanimatedSpies.withTiming>) =>
      reanimatedSpies.withTiming(...a),
    cancelAnimation: (...a: unknown[]) => reanimatedSpies.cancelAnimation(...a),
    Easing: { linear: (t: number) => t, inOut: (f: unknown) => f, ease: (t: number) => t },
  };
}
