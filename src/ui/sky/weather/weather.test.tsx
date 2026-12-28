import { render } from '@testing-library/react-native';
import type { SharedValue } from 'react-native-reanimated';

import { makeClouds } from '../shapes';
import { CloudDeck } from './CloudDeck';
import { Fog } from './Fog';
import { Lightning } from './Lightning';
import { MAX_PARTICLES } from './particles';
import { Rain } from './Rain';
import { Snow } from './Snow';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@shopify/react-native-skia', () => require('../testMocks').skiaMock());
jest.mock('react-native-reanimated', () => require('../testMocks').reanimatedMock());
/* eslint-enable @typescript-eslint/no-require-imports */

const clock = { value: 0.2 };
const base = {
  width: 390,
  height: 300,
  clock: clock as unknown as SharedValue<number>,
  opacity: 1,
};

type Node = { type: string; props: Record<string, any>; children?: (Node | string)[] | null };

function findAll(root: unknown, type: string): Node[] {
  const out: Node[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    const node = n as Node;
    if (node.type === type) out.push(node);
    (node.children ?? []).forEach(walk);
  };
  walk(root);
  return out;
}

const streaks = (n: Node) => (n.props.path.value as string).split('M').length - 1;

describe('weather layers', () => {
  it('Rain draws one path with a streak per drop and nothing at intensity 0', async () => {
    const t = await render(<Rain {...base} intensity={1} color="#aac" />);
    const paths = findAll(t.toJSON(), 'SkiaPath');
    expect(paths).toHaveLength(1);
    expect(streaks(paths[0]!)).toBe(MAX_PARTICLES.rain);
    const none = await render(<Rain {...base} intensity={0} color="#aac" />);
    expect(none.toJSON()).toBeNull();
  });

  it('Rain is frozen when still and ignores the clock', async () => {
    const t = await render(<Rain {...base} intensity={0.65} still color="#aac" />);
    const node = findAll(t.toJSON(), 'SkiaPath')[0]!;
    const a = node.props.path.value;
    clock.value = 0.9;
    expect(node.props.path.value).toBe(a);
    clock.value = 0.2;
  });

  it('Rain moves with the clock when not still', async () => {
    const t = await render(<Rain {...base} intensity={0.65} color="#aac" />);
    const node = findAll(t.toJSON(), 'SkiaPath')[0]!;
    const a = node.props.path.value;
    clock.value = 0.2013;
    expect(node.props.path.value).not.toBe(a);
    clock.value = 0.2;
  });

  it('Snow groups flakes into size buckets', async () => {
    const t = await render(<Snow {...base} intensity={1} />);
    const paths = findAll(t.toJSON(), 'SkiaPath');
    expect(paths).toHaveLength(3);
    expect(paths.reduce((n, p) => n + streaks(p), 0)).toBe(MAX_PARTICLES.snow);
    const none = await render(<Snow {...base} intensity={0} />);
    expect(none.toJSON()).toBeNull();
  });

  it('Fog renders three bands, none at intensity 0', async () => {
    const t = await render(<Fog {...base} intensity={0.65} />);
    expect(findAll(t.toJSON(), 'SkiaOval')).toHaveLength(3);
    const none = await render(<Fog {...base} intensity={0} />);
    expect(none.toJSON()).toBeNull();
  });

  it('Lightning is a full-canvas rect, absent when still', async () => {
    const t = await render(<Lightning {...base} intensity={1} />);
    const rects = findAll(t.toJSON(), 'SkiaRect');
    expect(rects).toHaveLength(1);
    expect(rects[0]!.props.width).toBe(390);
    expect(rects[0]!.props.opacity.value).toBeGreaterThanOrEqual(0);
    const still = await render(<Lightning {...base} intensity={1} still />);
    expect(still.toJSON()).toBeNull();
  });

  it('Lightning flash strength scales with storm intensity', async () => {
    const { lightningAlpha } = jest.requireActual('./particles') as typeof import('./particles');
    // Find a clock value mid-flash for the default seed.
    let at = 0;
    for (let c = 0; c < 1; c += 0.0004)
      if (lightningAlpha(c, 3) > 0.5) {
        at = c;
        break;
      }
    clock.value = at;
    const faint = await render(<Lightning {...base} intensity={0.35} />);
    const heavy = await render(<Lightning {...base} intensity={1} />);
    const a = findAll(faint.toJSON(), 'SkiaRect')[0]!.props.opacity.value;
    const b = findAll(heavy.toJSON(), 'SkiaRect')[0]!.props.opacity.value;
    clock.value = 0.2;
    expect(b).toBeGreaterThan(0);
    expect(a).toBeCloseTo(b * 0.35, 5);
  });

  it('CloudDeck grows with cover and renders nothing at none', async () => {
    const light = makeClouds(0.2);
    const heavy = makeClouds(1);
    expect(heavy.length).toBeGreaterThan(light.length);
    const avg = (c: typeof heavy, k: 'w' | 'y') => c.reduce((s, x) => s + x[k], 0) / c.length;
    expect(avg(heavy, 'w')).toBeGreaterThan(avg(light, 'w'));
    expect(avg(heavy, 'y')).toBeGreaterThan(avg(light, 'y'));
    const none = await render(<CloudDeck {...base} intensity={1} cover={0} tone="#fff" />);
    expect(none.toJSON()).toBeNull();
    const t = await render(<CloudDeck {...base} intensity={1} cover={0.5} tone="#fff" />);
    expect(findAll(t.toJSON(), 'SkiaOval')).toHaveLength(makeClouds(0.5).length * 3);
  });
});
