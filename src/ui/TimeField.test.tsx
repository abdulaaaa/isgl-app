import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { ThemeProvider } from './theme';
import { timeLabel, timeOptions } from './time';
import { TimeField } from './TimeField';

const changes = jest.fn();

function Harness({
  start = null,
  min,
  error,
  inputRef,
}: {
  start?: string | null;
  min?: string;
  error?: string;
  inputRef?: React.Ref<{ focus: () => void }>;
}) {
  const [value, setValue] = useState(start);
  return (
    <TimeField
      label="Starts"
      value={value}
      min={min}
      error={error}
      inputRef={inputRef}
      onChange={(next) => {
        changes(next);
        setValue(next);
      }}
    />
  );
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <ThemeProvider appearance="light" skyPhase="midday">
    {children}
  </ThemeProvider>
);
const row = () => screen.getByRole('button', { name: /^Starts/ });
const radio = (name: string) => screen.getByRole('radio', { name });

beforeEach(() => changes.mockReset());

describe('times', () => {
  it('are labelled on the 12-hour clock', () => {
    expect(timeLabel('18:30')).toBe('6:30 PM');
    expect(timeLabel('06:00')).toBe('6:00 AM');
    expect(timeLabel('12:00')).toBe('12:00 PM');
    expect(timeLabel('00:30')).toBe('12:30 AM');
  });

  it('run every half hour from 6 in the morning to 11:30 at night', () => {
    const all = timeOptions();
    expect(all).toHaveLength(36);
    expect(all.slice(0, 2)).toEqual(['06:00', '06:30']);
    expect(all.at(-1)).toBe('23:30');
  });

  it('can be limited to those later than another', () => {
    expect(timeOptions('22:30')).toEqual(['23:00', '23:30']);
    expect(timeOptions('23:30')).toEqual([]);
  });
});

it('opens in place, and closes once a time is chosen', async () => {
  await render(<Harness />, { wrapper });
  expect(screen.getByText('Choose a time')).toBeOnTheScreen();
  expect(row()).toBeCollapsed();
  expect(screen.queryByRole('radio')).toBeNull();

  await fireEvent.press(row());
  expect(row()).toBeExpanded();
  expect(screen.getAllByRole('radio')).toHaveLength(36);

  await fireEvent.press(radio('6:30 PM'));
  expect(changes).toHaveBeenCalledWith('18:30');
  expect(screen.getByText('6:30 PM')).toBeOnTheScreen();
  expect(row()).toBeCollapsed();
  expect(screen.queryByRole('radio')).toBeNull();
});

it('puts the screen reader back on the row after choosing', async () => {
  const focus = jest
    .spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
    .mockImplementation(() => {});
  await render(<Harness />, { wrapper });
  await fireEvent.press(row());
  await fireEvent.press(radio('6:30 PM'));
  expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus');
  focus.mockRestore();
});

it('marks the chosen time and offers only those after the minimum', async () => {
  await render(<Harness start="22:00" min="21:00" />, { wrapper });
  await fireEvent.press(row());
  expect(screen.getAllByRole('radio')).toHaveLength(5);
  expect(radio('10:00 PM')).toBeChecked();
  expect(screen.queryByRole('radio', { name: '9:00 PM' })).toBeNull();
});

it('says when no time is left', async () => {
  await render(<Harness min="23:30" />, { wrapper });
  await fireEvent.press(row());
  expect(screen.getByText('No later times that day.')).toBeOnTheScreen();
});

it('shows an error', async () => {
  await render(<Harness error="Choose a start time" />, { wrapper });
  expect(screen.getByText('Choose a start time')).toBeOnTheScreen();
});

it('lets a form send the cursor to it', async () => {
  const ref = createRef<{ focus: () => void }>();
  await render(<Harness inputRef={ref} />, { wrapper });
  expect(typeof ref.current?.focus).toBe('function');
});

describe('the keyboard on the web', () => {
  const siblings = Array.from({ length: 36 }, () => ({ focus: jest.fn() }));
  const press = (name: string, key: string) =>
    fireEvent(radio(name), 'keyDown', {
      key,
      preventDefault: jest.fn(),
      currentTarget: { parentElement: { children: siblings } },
    });

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web');
    siblings.forEach((s) => s.focus.mockReset());
  });
  afterEach(() => jest.restoreAllMocks());

  it('is reached by Tab once, and arrows move without choosing', async () => {
    await render(<Harness />, { wrapper });
    await fireEvent.press(row());
    expect(radio('6:00 AM').props.tabIndex).toBe(0);
    expect(radio('6:30 AM').props.tabIndex).toBe(-1);
    await press('6:00 AM', 'ArrowRight');
    expect(siblings[1]!.focus).toHaveBeenCalled();
    await press('6:00 AM', 'ArrowLeft');
    expect(siblings[35]!.focus).toHaveBeenCalled();
    expect(changes).not.toHaveBeenCalled();
  });

  it('chooses with Space', async () => {
    await render(<Harness />, { wrapper });
    await fireEvent.press(row());
    await press('7:00 AM', ' ');
    expect(changes).toHaveBeenCalledWith('07:00');
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('closes on Escape without choosing', async () => {
    await render(<Harness />, { wrapper });
    await fireEvent.press(row());
    await press('7:00 AM', 'Escape');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(changes).not.toHaveBeenCalled();
  });
});
