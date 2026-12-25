import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { ChoiceField } from './ChoiceField';
import { ThemeProvider } from './theme';

const OPTIONS = [
  { key: 'a', label: 'First' },
  { key: 'b', label: 'Second' },
] as const;

function Harness() {
  const [value, setValue] = useState<'a' | 'b' | null>(null);
  return <ChoiceField label="Pick" options={OPTIONS} value={value} onChange={setValue} />;
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <ThemeProvider appearance="light" skyPhase="midday">
    {children}
  </ThemeProvider>
);
const radio = (name: string) => screen.getByRole('radio', { name });

describe('the keyboard on the web', () => {
  const focus = [jest.fn(), jest.fn()];
  const press = (name: string, key: string) =>
    fireEvent(radio(name), 'keyDown', {
      key,
      preventDefault: jest.fn(),
      currentTarget: { parentElement: { children: focus.map((f) => ({ focus: f })) } },
    });

  beforeEach(() => jest.replaceProperty(Platform, 'OS', 'web'));
  afterEach(() => jest.restoreAllMocks());

  it('moves the choice and the focus with the arrows, and round the end', async () => {
    await render(<Harness />, { wrapper });
    await press('First', 'ArrowRight');
    expect(radio('Second')).toBeChecked();
    expect(focus[1]).toHaveBeenCalledTimes(1);
    await press('Second', 'ArrowDown');
    expect(radio('First')).toBeChecked();
    expect(focus[0]).toHaveBeenCalledTimes(1);
  });

  it('chooses with Space', async () => {
    await render(<Harness />, { wrapper });
    await press('First', ' ');
    expect(radio('First')).toBeChecked();
  });
});
