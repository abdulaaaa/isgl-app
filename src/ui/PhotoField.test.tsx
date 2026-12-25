import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { useState, type ReactNode } from 'react';

import { pickPhoto, preloadPhotoTools, preparePhoto } from './photo';
import { PhotoField } from './PhotoField';
import { ThemeProvider } from './theme';

jest.mock('./photo', () => ({
  preloadPhotoTools: jest.fn(),
  pickPhoto: jest.fn(),
  preparePhoto: jest.fn(),
  forgetPhoto: jest.fn(),
}));

const preload = jest.mocked(preloadPhotoTools);
const pick = jest.mocked(pickPhoto);
const prepare = jest.mocked(preparePhoto);
const changes = jest.fn();

function Harness({ start = null, error }: { start?: string | null; error?: string }) {
  const [value, setValue] = useState(start);
  return (
    <PhotoField
      label="Photo (optional)"
      value={value}
      error={error}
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
const chooser = () => screen.getByRole('button', { name: /Choose a photo/ });
const press = () => fireEvent.press(chooser());
const later = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};
const BAD = 'We couldn\u2019t use that photo. Try another one.';

beforeEach(() => {
  changes.mockReset();
  preload.mockReset().mockResolvedValue();
  pick.mockReset().mockResolvedValue('file://a.jpg');
  prepare.mockReset().mockResolvedValue('QUJD');
});

it('loads the picker when shown, before anyone taps', async () => {
  await render(<Harness />, { wrapper });
  expect(preload).toHaveBeenCalled();
  expect(pick).not.toHaveBeenCalled();
});

it('gives the parent the prepared photo, shows it, and can remove it', async () => {
  await render(<Harness />, { wrapper });
  await press();
  expect(prepare).toHaveBeenCalledWith('file://a.jpg');
  expect(changes).toHaveBeenLastCalledWith('QUJD');
  expect(screen.getByLabelText('Chosen photo').props.source).toEqual({
    uri: 'data:image/jpeg;base64,QUJD',
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Remove photo' }));
  expect(changes).toHaveBeenLastCalledWith(null);
  expect(screen.queryByLabelText('Chosen photo')).toBeNull();
});

it('changes nothing when the choice is cancelled', async () => {
  pick.mockResolvedValue(null);
  await render(<Harness />, { wrapper });
  await press();
  expect(changes).not.toHaveBeenCalled();
  expect(prepare).not.toHaveBeenCalled();
  expect(screen.queryByText(BAD)).toBeNull();
  expect(chooser()).toBeEnabled();
});

it('waits with the button off while the photo is prepared', async () => {
  const work = later<string>();
  prepare.mockReturnValue(work.promise);
  await render(<Harness />, { wrapper });
  await press();
  const busy = screen.getByRole('button', { name: /Preparing photo/ });
  expect(busy).toBeDisabled();
  await act(async () => work.resolve('QUJD'));
  expect(screen.getByLabelText('Chosen photo')).toBeOnTheScreen();
});

it('says so when a photo can\u2019t be used, until another try', async () => {
  prepare.mockRejectedValueOnce(new Error('unreadable'));
  await render(<Harness />, { wrapper });
  await press();
  expect(screen.getByText(BAD)).toBeOnTheScreen();
  expect(changes).not.toHaveBeenCalled();
  await press();
  expect(screen.queryByText(BAD)).toBeNull();
});

it('shows the form\u2019s own error', async () => {
  await render(<Harness error="Add a photo" />, { wrapper });
  expect(screen.getByText('Add a photo')).toBeOnTheScreen();
});

it('ignores a result that arrives after it has gone', async () => {
  const work = later<string>();
  prepare.mockReturnValue(work.promise);
  const { unmount } = await render(<Harness />, { wrapper });
  await press();
  await unmount();
  await act(async () => work.resolve('QUJD'));
  expect(changes).not.toHaveBeenCalled();
});

it('still lets someone try if loading ahead failed', async () => {
  preload.mockRejectedValue(new Error('offline'));
  await render(<Harness />, { wrapper });
  await press();
  expect(changes).toHaveBeenLastCalledWith('QUJD');
});

it('can be tried again in a browser that never says the chooser was closed', async () => {
  const web = jest.replaceProperty(Platform, 'OS', 'web');
  pick.mockReturnValueOnce(new Promise(() => undefined));
  await render(<Harness />, { wrapper });
  await press();
  expect(chooser()).toBeEnabled();
  await press();
  expect(changes).toHaveBeenLastCalledWith('QUJD');
  web.restore();
});
