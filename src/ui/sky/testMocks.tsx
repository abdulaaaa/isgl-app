/**
 * Test-only doubles for Skia and Reanimated. Skia draws nothing in Jest and
 * Reanimated needs a native runtime, so both are replaced by light fakes that
 * keep the element tree inspectable and the animation calls spy-able. jest.setup.ts
 * installs the Reanimated fake for every test file.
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
    ImageSVG: host('SkiaImageSVG'),
    Skia: { SVG: { MakeFromString: (svg: string) => ({ svg }) } },
    vec: (x = 0, y = x) => ({ x, y }),
    interpolateColors: (v: number, _in: number[], out: string[]) => (v >= 0.5 ? out[1] : out[0]),
  };
}

export const reanimatedSpies = {
  withTiming: jest.fn((to: number, _config?: unknown): number => to),
  withRepeat: jest.fn((to: number): number => to),
  /** Latest frame callback and its controller, per useFrameCallback call. */
  frame: {
    callback: null as null | ((info: { timeSincePreviousFrame: number | null }) => void),
    setActive: jest.fn(),
  },
  reducedMotion: false,
};

function animatedView(props: Props) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native') as typeof import('react-native');
  return createElement(View, props);
}

function animatedScrollView(props: Props) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { ScrollView } = require('react-native') as typeof import('react-native');
  return createElement(ScrollView, props);
}

function animatedText(props: Props) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text } = require('react-native') as typeof import('react-native');
  return createElement(Text, props);
}

export function reanimatedMock() {
  return {
    __esModule: true,
    useSharedValue: <T,>(init: T) =>
      useRef({
        value: init,
        set(next: T) {
          this.value = next;
        },
      }).current,
    // Lazy, so tests can move the transition progress and read the result.
    useDerivedValue: <T,>(fn: () => T) => ({
      get value() {
        return fn();
      },
    }),
    useReducedMotion: () => reanimatedSpies.reducedMotion,
    useFrameCallback: (cb: (info: { timeSincePreviousFrame: number | null }) => void) => {
      reanimatedSpies.frame.callback = cb;
      return { setActive: reanimatedSpies.frame.setActive, isActive: false, callbackId: 0 };
    },
    withTiming: (to: number, config?: unknown) => reanimatedSpies.withTiming(to, config),
    withRepeat: (to: number) => reanimatedSpies.withRepeat(to),
    withSpring: (to: number) => to,
    useAnimatedScrollHandler: () => undefined,
    useAnimatedRef: () => useRef(null),
    useScrollOffset: () => useRef({ value: 0 }).current,
    // Like the real thing, an animated style follows its shared values: each property is read
    // from them when the style is read, not frozen at render time.
    useAnimatedStyle: <T extends object>(fn: () => T): T => {
      const style = {} as T;
      for (const key of Object.keys(fn())) {
        Object.defineProperty(style, key, {
          enumerable: true,
          get: () => fn()[key as keyof T],
        });
      }
      return style;
    },
    Easing: { bezier: () => (t: number) => t },
    default: {
      View: animatedView,
      Text: animatedText,
      ScrollView: animatedScrollView,
      createAnimatedComponent: <T,>(component: T): T => component,
    },
  };
}
