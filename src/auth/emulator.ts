import { Platform } from 'react-native';

/**
 * The local Firebase emulators' address. On an Android device or emulator, forward the ports first:
 * `adb reverse tcp:9099 tcp:9099`, and the same for 5001 and 8085.
 */
export const EMULATOR_HOST = '127.0.0.1';

const LOCAL_HOSTNAMES = ['localhost', '127.0.0.1'];

/**
 * True only when EXPO_PUBLIC_FIREBASE_EMULATORS=1 and this is a development build or a web page
 * served from this machine, so a production page on a real host can never use the emulators.
 */
export function isEmulatorMode(): boolean {
  if (process.env.EXPO_PUBLIC_FIREBASE_EMULATORS !== '1') return false;
  if (__DEV__) return true;
  return Platform.OS === 'web' && LOCAL_HOSTNAMES.includes(globalThis.location?.hostname ?? '');
}
