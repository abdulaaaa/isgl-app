import { render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { Pager, usePagerPosition } from './Pager.web';

const WIDTH = 390;

/** As much of a scrolling element as the pager uses. */
class MockScroller extends EventTarget {
  scrollLeft = 0;
  clientWidth = WIDTH;
  childElementCount = 3;
  style: Record<string, string> = {};
}
let mockScroller: MockScroller;

jest.mock('react-native', () => {
  const actual = jest.requireActual('react-native');
  const { createElement, useImperativeHandle } = jest.requireActual('react');
  const MockView = ({ ref, ...rest }: { ref?: never }) => {
    useImperativeHandle(ref, () => mockScroller);
    return createElement(actual.View, rest);
  };
  return new Proxy(actual, { get: (t, key) => (key === 'View' ? MockView : t[key]) });
});

let frames: FrameRequestCallback[] = [];
let clock = 0;
/** Runs the animation frames of this many milliseconds. */
const pass = (ms: number) => {
  for (const end = clock + ms; clock < end;) {
    clock += 16;
    const due = frames;
    frames = [];
    for (const f of due) f(clock);
  }
};
const send = (type: string, touches = 1) =>
  mockScroller.dispatchEvent(Object.assign(new Event(type), { touches: Array(touches) }));

const onIndexChange = jest.fn();
function Pages({ index }: { index: number }) {
  const position = usePagerPosition(0);
  return (
    <Pager index={index} onIndexChange={onIndexChange} position={position} width={WIDTH}>
      {['a', 'b', 'c'].map((t) => (
        <Text key={t}>{t}</Text>
      ))}
    </Pager>
  );
}

const original = [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame] as const;
beforeEach(async () => {
  onIndexChange.mockClear();
  mockScroller = new MockScroller();
  frames = [];
  clock = 0;
  jest.spyOn(performance, 'now').mockImplementation(() => clock);
  globalThis.requestAnimationFrame = (f) => frames.push(f);
  globalThis.cancelAnimationFrame = () => void (frames = []);
  const screen = await render(<Pages index={0} />);
  // A tab was tapped, and its page is on the way.
  await screen.rerender(<Pages index={1} />);
  pass(32);
});
afterEach(() => {
  [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame] = original;
  jest.restoreAllMocks();
});

it('still turns the page when the screen is tapped on the way', () => {
  expect(mockScroller.scrollLeft).toBeLessThan(WIDTH);
  send('touchstart');
  send('touchend', 0);
  pass(600);
  expect(mockScroller.scrollLeft).toBe(WIDTH);
  expect(onIndexChange).not.toHaveBeenCalled();
});

it.each(['touchmove', 'wheel'])('is at the new page at once on a %s on the way', (type) => {
  send('touchstart');
  send(type);
  expect(mockScroller.scrollLeft).toBe(WIDTH);
  expect(mockScroller.style.scrollSnapType).toBe('x mandatory');
  send('scrollend');
  expect(onIndexChange).not.toHaveBeenCalled();
});
