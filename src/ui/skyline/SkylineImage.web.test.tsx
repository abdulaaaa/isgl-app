import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { skylineLayers } from './drawing';
import { SkylineImage } from './SkylineImage.web';

const layers = skylineLayers({
  phase: 'midday',
  snow: false,
  moon: null,
  width: 390,
  below: 92,
  cars: 1,
  crowd: 'full',
});
const css = (key: string) =>
  StyleSheet.flatten(screen.getByTestId(`skyline-${key}`).props.style) as Record<string, unknown>;
const show = async (reduced: boolean) => {
  const matchMedia = () => ({ matches: reduced });
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
  await render(<SkylineImage layers={layers} width={390} height={320} />);
};
afterEach(() => {
  delete (window as { matchMedia?: unknown }).matchMedia;
});

it('sways only the trees, from their roots, and ties the far campus to the scroll', async () => {
  await show(false);
  for (const key of ['treesBehind', 'treesFront']) {
    expect(css(key)).toMatchObject({ animationIterationCount: 'infinite' });
    expect(css(key).transformOrigin).toMatch(/^50% \d/);
  }
  expect(css('far').animationTimeline).toBe('view()');
  expect(css('masjid').animationKeyframes).toBeUndefined();
  expect(css('front').animationKeyframes).toBeUndefined();
});

it('keeps everything still with reduce motion on', async () => {
  await show(true);
  for (const { key } of layers) expect(css(key).animationKeyframes).toBeUndefined();
});

it('leaves the far campus in place in Safari, which drew it in front of the masjid', async () => {
  Object.defineProperty(window, 'GestureEvent', { configurable: true, value: class {} });
  try {
    await show(false);
    expect(css('far').animationKeyframes).toBeUndefined();
    expect(css('far').animationTimeline).toBeUndefined();
    expect(css('treesFront').animationIterationCount).toBe('infinite');
  } finally {
    delete (window as { GestureEvent?: unknown }).GestureEvent;
  }
});
