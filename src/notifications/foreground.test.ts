import { foregroundBehavior, installForegroundHandler } from './foreground';

it('shows reminders that arrive while the app is open, with sound and no badge', async () => {
  const set = jest.fn();
  installForegroundHandler(set);
  const handler = set.mock.calls[0]![0] as { handleNotification: () => Promise<unknown> };
  await expect(handler.handleNotification()).resolves.toEqual(foregroundBehavior);
  expect(foregroundBehavior).toEqual({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  });
});
