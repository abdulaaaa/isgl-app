// Everything that needs firebase/auth. Only ever reached through import(), so it stays out of the
// web app's first download.
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  getAuth,
  getReactNativePersistence,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithCredential,
  signInWithCustomToken,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';
import { Platform } from 'react-native';

import { getFirebaseApp } from '../data/firebase';
import { appStorage } from '../state/storage';
import { EMULATOR_HOST, isEmulatorMode } from './emulator';
import type { AuthUser } from './types';

/** The app's MMKV storage in the AsyncStorage shape Firebase expects. */
const sessionStorage = {
  getItem: async (key: string) => appStorage.getString(key) ?? null,
  setItem: async (key: string, value: string) => {
    appStorage.set(key, value);
  },
  removeItem: async (key: string) => {
    appStorage.remove(key);
  },
};

function createAuth(): Auth {
  const app = getFirebaseApp();
  try {
    return initializeAuth(
      app,
      Platform.OS === 'web'
        ? {
            persistence: [indexedDBLocalPersistence, browserLocalPersistence],
            popupRedirectResolver: browserPopupRedirectResolver,
          }
        : { persistence: getReactNativePersistence(sessionStorage) },
    );
  } catch (error) {
    // Fast refresh re-runs this module while the app keeps its Auth instance.
    if ((error as { code?: string }).code === 'auth/already-initialized') return getAuth(app);
    throw error;
  }
}

export function createClient(onUser: (user: AuthUser | null) => void) {
  const auth = createAuth();
  if (isEmulatorMode()) connectAuthEmulator(auth, `http://${EMULATOR_HOST}:9099`);
  onAuthStateChanged(auth, (user) =>
    onUser(
      user && {
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
        name: user.displayName,
      },
    ),
  );

  const signInWithIdToken = async (idToken: string) => {
    await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
  };

  return {
    ready: () => auth.authStateReady(),
    /** Web: opens the popup before its first await, so the browser still counts the tap. */
    async popup(): Promise<void> {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    },
    signInWithIdToken,
    async signInWithToken(token: string): Promise<void> {
      await signInWithCustomToken(auth, token);
    },
    signOut: () => signOut(auth),
  };
}

export type AuthClient = ReturnType<typeof createClient>;
