// Android only, and only ever reached through import(): loading the library creates its native
// object. nativeGoogle.web.ts keeps it out of the web build.
import { GoogleOneTapSignIn } from 'react-native-nitro-google-signin';

import { AuthError } from './types';

/** Shows Google's account sheet. null when the person dismisses it. */
export async function getGoogleIdToken(webClientId: string): Promise<string | null> {
  GoogleOneTapSignIn.configure({ webClientId });
  await GoogleOneTapSignIn.checkPlayServices();
  const response = await GoogleOneTapSignIn.presentExplicitSignIn();
  if (response.type === 'cancelled') return null;
  const idToken = response.data?.idToken;
  if (!idToken) throw new AuthError('unknown');
  return idToken;
}

/** Forgets the chosen account, so the next sign-in asks again. */
export async function signOutOfGoogle(webClientId: string): Promise<void> {
  GoogleOneTapSignIn.configure({ webClientId });
  await GoogleOneTapSignIn.signOut();
}
