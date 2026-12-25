// firebase/auth ships getReactNativePersistence in its React Native build, but its package "types"
// entry points at the web typings, which leave it out.
import type { Persistence, ReactNativeAsyncStorage } from 'firebase/auth';

declare module 'firebase/auth' {
  export function getReactNativePersistence(storage: ReactNativeAsyncStorage): Persistence;
}
