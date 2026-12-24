// Web signs in with Firebase's popup; this stands in so the native library is never bundled.
import { AuthError } from './types';

export async function getGoogleIdToken(_webClientId: string): Promise<string | null> {
  throw new AuthError('unavailable');
}

export async function signOutOfGoogle(_webClientId: string): Promise<void> {}
