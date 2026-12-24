import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { SegmentedControl } from './SegmentedControl';
import { reanimatedSpies } from './sky/testMocks';
import { ThemeProvider } from './theme';

const OPTIONS = [
  { key: 'a', label: 'Athan' },
  { key: 'i', label: 'Iqamah' },
  { key: 'b', label: 'Both' },
] as const;

async function setup(onChange = jest.fn()) {
  await render(
    <ThemeProvider appearance="dark" skyPhase="midday">
      <SegmentedControl
        accessibilityLabel="Times shown"
        options={OPTIONS}
        value="a"
        onChange={onChange}
        testIDPrefix="view"
      />
    </ThemeProvider>,
  );
  // The thumb is sized from the measured track.
  await fireEvent(screen.getByTestId('view-track'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 304, height: 48 } },
  });
  return onChange;
}

describe('SegmentedControl', () => {
  beforeEach(() => {
    reanimatedSpies.withTiming.mockClear();
    reanimatedSpies.reducedMotion = false;
  });

  it('renders a labelled tablist with exactly one selected tab', async () => {
    await setup();
    expect(screen.getByLabelText('Times shown').props.accessibilityRole).toBe('tablist');
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(tabs.filter((t) => t.props.accessibilityState?.selected)).toHaveLength(1);
    expect(screen.getByRole('tab', { name: 'Athan', selected: true })).toBeTruthy();
    expect(screen.getByTestId('view-i')).toBeTruthy();
  });

  it('calls onChange with the pressed key', async () => {
    const onChange = await setup();
    await fireEvent.press(screen.getByRole('tab', { name: 'Iqamah' }));
    expect(onChange).toHaveBeenCalledWith('i');
  });

  it('slides the thumb when the value changes', async () => {
    await setup();
    reanimatedSpies.withTiming.mockClear();
    await screen.rerender(
      <ThemeProvider appearance="dark" skyPhase="midday">
        <SegmentedControl
          accessibilityLabel="Times shown"
          options={OPTIONS}
          value="b"
          onChange={jest.fn()}
          testIDPrefix="view"
        />
      </ThemeProvider>,
    );
    expect(reanimatedSpies.withTiming).toHaveBeenCalledWith(
      200,
      expect.objectContaining({ duration: 180 }),
    );
    expect(StyleSheet.flatten(screen.getByTestId('view-thumb').props.style)).toMatchObject({
      width: 100,
      transform: [{ translateX: 200 }],
    });
  });

  it('slides away from the first segment too', async () => {
    await setup();
    reanimatedSpies.withTiming.mockClear();
    await fireEvent.press(screen.getByRole('tab', { name: 'Iqamah' }));
    await screen.rerender(
      <ThemeProvider appearance="dark" skyPhase="midday">
        <SegmentedControl
          accessibilityLabel="Times shown"
          options={OPTIONS}
          value="i"
          onChange={jest.fn()}
          testIDPrefix="view"
        />
      </ThemeProvider>,
    );
    expect(reanimatedSpies.withTiming).toHaveBeenCalledWith(
      100,
      expect.objectContaining({ duration: 180 }),
    );
  });

  it('moves the thumb without animating when reduce motion is on', async () => {
    reanimatedSpies.reducedMotion = true;
    await setup();
    await screen.rerender(
      <ThemeProvider appearance="dark" skyPhase="midday">
        <SegmentedControl
          accessibilityLabel="Times shown"
          options={OPTIONS}
          value="b"
          onChange={jest.fn()}
          testIDPrefix="view"
        />
      </ThemeProvider>,
    );
    expect(reanimatedSpies.withTiming).not.toHaveBeenCalled();
  });
});
