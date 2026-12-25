import { fireEvent, render, screen } from '@testing-library/react-native';

import { Button, Notice, StatusPill, TextField } from './form';
import { ThemeProvider } from './theme';

const show = (ui: React.ReactNode) =>
  render(
    <ThemeProvider appearance="light" skyPhase="midday">
      {ui}
    </ThemeProvider>,
  );

it('names a field and reads its error with it', async () => {
  const onChangeText = jest.fn();
  await show(
    <TextField
      label="Phone"
      hint="For pickup"
      error="Enter a number"
      onChangeText={onChangeText}
    />,
  );
  const field = screen.getByLabelText('Phone');
  expect(field.props.accessibilityHint).toBe('Enter a number. For pickup');
  await fireEvent.changeText(field, '765');
  expect(onChangeText).toHaveBeenCalledWith('765');
  expect(screen.getByText('Enter a number')).toBeOnTheScreen();
});

it.each([{ busy: true }, { disabled: true }])('ignores taps while %j', async (state) => {
  const onPress = jest.fn();
  await show(<Button label="Send" onPress={onPress} {...state} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  expect(onPress).not.toHaveBeenCalled();
});

it('shows a status as words, and a notice with its action', async () => {
  const onPress = jest.fn();
  await show(
    <>
      <StatusPill label="Waiting" tone="waiting" />
      <Notice tone="bad" title="Not loaded" action={{ label: 'Try again', onPress }} />
    </>,
  );
  expect(screen.getByText('Waiting')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(onPress).toHaveBeenCalled();
});
