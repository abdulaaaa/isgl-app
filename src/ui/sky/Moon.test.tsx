import { render } from '@testing-library/react-native';

import { Moon } from './Moon';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@shopify/react-native-skia', () => require('./testMocks').skiaMock());
jest.mock('react-native-reanimated', () => require('./testMocks').reanimatedMock());
/* eslint-enable @typescript-eslint/no-require-imports */

type Node = { type: string; props: Record<string, any>; children?: (Node | string)[] | null };
function findAll(n: unknown, type: string, out: Node[] = []): Node[] {
  if (!n || typeof n !== 'object') return out;
  if (Array.isArray(n)) {
    n.forEach((c) => findAll(c, type, out));
    return out;
  }
  const node = n as Node;
  if (node.type === type) out.push(node);
  (node.children ?? []).forEach((c) => findAll(c, type, out));
  return out;
}

const base = {
  x: 100,
  y: 80,
  radius: 20,
  waxing: true,
  fade: { value: 1 } as any,
  visible: { from: 0, to: 1 },
  color: { from: '#fff', to: '#eee' },
};

describe('<Moon>', () => {
  it('full moon renders a lit path and clipped crater circles', async () => {
    const { toJSON } = await render(<Moon {...base} illumination={1} />);
    const tree = toJSON();
    expect(findAll(tree, 'SkiaPath')).toHaveLength(1);
    const clipped = findAll(tree, 'SkiaGroup').filter(
      (g) =>
        typeof g.props.clip === 'string' &&
        g.props.clip === findAll(tree, 'SkiaPath')[0]?.props.path,
    );
    expect(clipped.length).toBeGreaterThan(0);
    expect(findAll(clipped[0]!, 'SkiaCircle').length).toBeGreaterThanOrEqual(6);
  });
  it('new moon renders no lit path but keeps the earthshine disc', async () => {
    const { toJSON } = await render(<Moon {...base} illumination={0} />);
    expect(findAll(toJSON(), 'SkiaPath')).toHaveLength(0);
    expect(findAll(toJSON(), 'SkiaCircle').length).toBeGreaterThan(0);
  });
});
