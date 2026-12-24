import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { reanimatedSpies } from './sky/testMocks';
import {
  compositeOver,
  contrastRatio,
  dark,
  light,
  skyPalettes,
  ThemeProvider,
  type Appearance,
} from './theme';
import { Toggle } from './Toggle.web';

type Props = { value?: boolean; disabled?: boolean; appearance?: Appearance };

const tree = (p: Props, onValueChange: (v: boolean) => void) => (
  <ThemeProvider appearance={p.appearance ?? 'light'} skyPhase="midday">
    <Toggle
      accessibilityLabel="Sunrise"
      testID="t"
      value={p.value ?? false}
      disabled={p.disabled}
      onValueChange={onValueChange}
    />
  </ThemeProvider>
);

async function setup(p: Props = {}) {
  const onValueChange = jest.fn();
  await render(tree(p, onValueChange));
  return onValueChange;
}

const style = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID, { includeHiddenElements: true }).props.style);

const key = (k: string, extra: object = {}) => ({ key: k, preventDefault: jest.fn(), ...extra });

describe('Toggle (web)', () => {
  beforeEach(() => {
    reanimatedSpies.withTiming.mockClear();
    reanimatedSpies.reducedMotion = false;
  });

  it('is a labelled switch that says whether it is checked', async () => {
    await setup({ value: true });
    const el = screen.getByRole('switch', { name: 'Sunrise', checked: true });
    expect(el.props.testID).toBe('t');
  });

  it('is a 44x26 pill with a 20px white knob inset by 3px, at least 44px to hit', async () => {
    await setup();
    expect(style('t')).toMatchObject({ width: 44, height: 44 });
    expect(style('t-track')).toMatchObject({ width: 44, height: 26, borderWidth: 1 });
    // The knob is placed inside the 1px border: 2 + 1 = 3px from the edge.
    expect(style('t-knob')).toMatchObject({
      width: 20,
      height: 20,
      left: 2,
      top: 2,
      backgroundColor: light.star,
      transform: [{ translateX: 0 }],
    });
  });

  it.each([
    ['light', light],
    ['dark', dark],
  ] as const)('takes its %s colours from the theme, never teal', async (appearance, palette) => {
    await setup({ appearance });
    expect(style('t-track')).toMatchObject({
      backgroundColor: palette.inkFaint,
      borderColor: palette.inkMuted,
    });
    await screen.rerender(tree({ appearance, value: true }, jest.fn()));
    expect(style('t-track')).toMatchObject({
      backgroundColor: palette.accent,
      borderColor: palette.accent,
    });
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/#009688|#A3D3CF/i);
  });

  it('stands out from the card at 3:1 in every palette, on and off', () => {
    for (const p of [light, dark, ...Object.values(skyPalettes)]) {
      for (const sky of [p.skyTop, p.skyBottom]) {
        const card = compositeOver(p.glass, sky);
        // Off is carried by the border, on by the accent track.
        expect([p.name, contrastRatio(p.inkMuted, card) >= 3]).toEqual([p.name, true]);
        expect([p.name, contrastRatio(p.accent, card) >= 3]).toEqual([p.name, true]);
      }
    }
  });

  it.each([true, false])('pressing it from %s asks for the opposite', async (value) => {
    const onValueChange = await setup({ value });
    await fireEvent.press(screen.getByRole('switch'));
    expect(onValueChange).toHaveBeenCalledWith(!value);
  });

  it('toggles on Space without scrolling the page, once per key press', async () => {
    const onValueChange = await setup();
    const space = key(' ');
    await fireEvent(screen.getByTestId('t'), 'keyDown', space);
    await fireEvent(screen.getByTestId('t'), 'keyDown', key(' ', { repeat: true }));
    expect(space.preventDefault).toHaveBeenCalled();
    expect(onValueChange.mock.calls).toEqual([[true]]);
  });

  // react-native-web turns Enter into onPress itself; doing it here too would toggle twice.
  it('leaves Enter to the press handling', async () => {
    const onValueChange = await setup();
    await fireEvent(screen.getByTestId('t'), 'keyDown', key('Enter'));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('does nothing when disabled', async () => {
    const onValueChange = await setup({ disabled: true });
    expect(screen.getByRole('switch', { disabled: true })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('t'));
    await fireEvent(screen.getByTestId('t'), 'keyDown', key(' '));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('shows a focus ring for the keyboard only', async () => {
    await setup();
    const ring = () => screen.queryByTestId('t-focus', { includeHiddenElements: true });
    expect(ring()).toBeNull();
    await fireEvent(screen.getByTestId('t'), 'focus', { target: { matches: () => true } });
    expect(style('t-focus')).toMatchObject({ borderColor: light.focusRing, borderWidth: 2 });
    await fireEvent(screen.getByTestId('t'), 'blur');
    expect(ring()).toBeNull();
    await fireEvent(screen.getByTestId('t'), 'focus', { target: { matches: () => false } });
    expect(ring()).toBeNull();
  });

  it('slides the knob across', async () => {
    await setup();
    reanimatedSpies.withTiming.mockClear();
    await screen.rerender(tree({ value: true }, jest.fn()));
    expect(reanimatedSpies.withTiming).toHaveBeenCalledWith(
      18,
      expect.objectContaining({ duration: 160 }),
    );
    expect(style('t-knob')).toMatchObject({ transform: [{ translateX: 18 }] });
  });

  it('jumps when reduce motion is on', async () => {
    reanimatedSpies.reducedMotion = true;
    await setup();
    await screen.rerender(tree({ value: true }, jest.fn()));
    expect(reanimatedSpies.withTiming).not.toHaveBeenCalled();
  });
});
