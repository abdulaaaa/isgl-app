import { fireEvent, render, screen } from '@testing-library/react-native';

import { light, ThemeProvider } from './theme';
import { Toggle } from './Toggle';

async function setup(props: { value?: boolean; disabled?: boolean } = {}) {
  const onValueChange = jest.fn();
  await render(
    <ThemeProvider appearance="light" skyPhase="midday">
      <Toggle
        accessibilityLabel="Sunrise"
        testID="t"
        value={props.value ?? false}
        disabled={props.disabled}
        onValueChange={onValueChange}
      />
    </ThemeProvider>,
  );
  return onValueChange;
}

describe('Toggle (native)', () => {
  it('is the platform switch, coloured from the theme', async () => {
    const onValueChange = await setup({ value: true });
    const el = screen.getByTestId('t');
    expect(el.props.value).toBe(true);
    expect(el.props.accessibilityLabel).toBe('Sunrise');
    expect(el.props.onTintColor).toBe(light.accent);
    await fireEvent(el, 'valueChange', false);
    expect(onValueChange).toHaveBeenCalledWith(false);
  });

  it('can be disabled', async () => {
    await setup({ disabled: true });
    expect(screen.getByTestId('t').props.disabled).toBe(true);
  });
});
