// Without a handler, expo-notifications drops a notification that arrives while the app is open:
// an Asr reminder with the app on screen, or the "ISGL updated a time" notice that fires right
// after fresh data loads, would never show. Imported once from the root layout.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const foregroundBehavior = {
  shouldShowBanner: true,
  shouldShowList: true,
  shouldPlaySound: true,
  shouldSetBadge: false,
};

export function installForegroundHandler(
  set: typeof Notifications.setNotificationHandler = Notifications.setNotificationHandler,
): void {
  set({ handleNotification: async () => foregroundBehavior });
}

// Skipped on web (no local notifications) and under Jest (tests call it with a fake).
if (Platform.OS !== 'web' && !process.env.JEST_WORKER_ID) installForegroundHandler();
