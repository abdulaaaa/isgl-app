import { render, screen } from '@testing-library/react-native';

import { PrayerListSkeleton } from './Skeleton';
import { reanimatedSpies } from './sky/testMocks';
import { ThemeProvider } from './theme';

const show = () =>
  render(
    <ThemeProvider appearance="dark" skyPhase="night">
      <PrayerListSkeleton />
    </ThemeProvider>,
  );

describe('PrayerListSkeleton', () => {
  beforeEach(() => reanimatedSpies.withRepeat.mockClear());
  afterEach(() => {
    reanimatedSpies.reducedMotion = false;
  });

  it('is announced as loading and never shows a time', async () => {
    await show();
    expect(screen.getByLabelText('Loading prayer times')).toBeTruthy();
    expect(screen.getAllByTestId('skeleton-row')).toHaveLength(7);
    expect(screen.queryByText(/./)).toBeNull();
    expect(reanimatedSpies.withRepeat).toHaveBeenCalled();
  });

  it('does not pulse under reduced motion', async () => {
    reanimatedSpies.reducedMotion = true;
    await show();
    expect(reanimatedSpies.withRepeat).not.toHaveBeenCalled();
  });
});
