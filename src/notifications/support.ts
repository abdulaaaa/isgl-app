import { Platform } from 'react-native';

/** Local prayer reminders need the iOS/Android app; browsers can't schedule them. */
export const remindersSupported = (): boolean => Platform.OS !== 'web';
