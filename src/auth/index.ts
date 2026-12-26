// Google sign-in. This module is safe to import from anywhere: the Firebase Auth, Functions and
// native Google code load on first use.
//
// There is no separate Firestore instance for signed-in reads: getDb() from ../data/firebase
// sends the user's token once Auth has loaded, so wait for useAuth() to report 'signedIn'.
import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { getFirebaseApp } from '../data/firebase';
import { appStorage } from '../state/storage';
import { importClient, importFunctions, importNativeGoogle } from './chunks';
import type { AuthClient } from './client';
import { isEmulatorMode } from './emulator';
import { isCancel, toAuthError } from './errors';
import { AuthError, type AuthState, type AuthUser } from './types';

export { AuthError, type AuthErrorCode, type AuthState, type AuthUser } from './types';

/** Kept across launches, so a session that ended while the app was closed is still noticed. */
const LAST_UID_KEY = 'auth.uid';

let state: AuthState = { status: 'loading' };
let client: AuthClient | undefined;
let loading: Promise<AuthClient> | undefined;
const listeners = new Set<() => void>();
const signedOutCallbacks = new Set<() => void>();

function publish(next: AuthState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function handleUser(user: AuthUser | null) {
  const lastUid = appStorage.getString(LAST_UID_KEY);
  if (lastUid !== undefined && lastUid !== user?.uid) {
    signedOutCallbacks.forEach((callback) => {
      try {
        callback();
      } catch (error) {
        console.error(error);
      }
    });
  }
  if (user) appStorage.set(LAST_UID_KEY, user.uid);
  else appStorage.remove(LAST_UID_KEY);
  publish(user ? { status: 'signedIn', user } : { status: 'signedOut' });
}

function load(): Promise<AuthClient> {
  loading ??= importClient()
    .then(({ createClient }) => (client = createClient(handleUser)))
    .catch((error: unknown) => {
      loading = undefined;
      throw error;
    });
  return loading;
}

/** Loads Auth ahead of a tap. Call on mount of any screen with a sign-in button. */
export async function preloadAuth(): Promise<void> {
  try {
    await load();
  } catch {
    // Not configured or offline: signInWithGoogle reports it.
    publish({ status: 'signedOut' });
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const getState = () => state;

export function useAuth(): AuthState {
  useEffect(() => {
    void preloadAuth();
  }, []);
  return useSyncExternalStore(subscribe, getState, getState);
}

const webClientId = () => process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

export function signInAvailability(): 'ready' | 'use-web' | 'unavailable' {
  if (Platform.OS === 'ios') return 'use-web';
  if (Platform.OS === 'android' && !webClientId()) return 'unavailable';
  try {
    getFirebaseApp();
  } catch {
    return 'unavailable';
  }
  return 'ready';
}

async function signInOnAndroid(auth: AuthClient): Promise<'ok' | 'cancelled'> {
  const { getGoogleIdToken } = await importNativeGoogle();
  const idToken = await getGoogleIdToken(webClientId()!);
  if (idToken === null) return 'cancelled';
  await auth.signInWithIdToken(idToken);
  return 'ok';
}

export async function signInWithGoogle(): Promise<'ok' | 'cancelled'> {
  if (signInAvailability() !== 'ready') throw new AuthError('unavailable');
  try {
    // No await before the popup when preloaded: browsers block popups opened after one.
    const auth = client ?? (await load());
    if (Platform.OS !== 'web') return await signInOnAndroid(auth);
    await auth.popup();
    return 'ok';
  } catch (error) {
    if (isCancel(error)) return 'cancelled';
    throw toAuthError(error);
  }
}

/** Signs a visitor in with the token the server gives for a right code. Works on every platform. */
export async function signInWithToken(token: string): Promise<void> {
  try {
    await (await load()).signInWithToken(token);
  } catch (error) {
    throw toAuthError(error);
  }
}

export async function signOut(): Promise<void> {
  const auth = await load();
  const id = webClientId();
  if (Platform.OS === 'android' && id) {
    try {
      const { signOutOfGoogle } = await importNativeGoogle();
      await signOutOfGoogle(id);
    } catch (error) {
      // The Firebase session is what matters; end it regardless.
      console.warn(error);
    }
  }
  await auth.signOut();
}

/** Runs cb on sign-out and when the account changes, to clear cached private data. */
export function onSignedOut(cb: () => void): () => void {
  signedOutCallbacks.add(cb);
  return () => {
    signedOutCallbacks.delete(cb);
  };
}

export async function callFunction<T>(name: string, data: unknown): Promise<T> {
  const auth = await load();
  await auth.ready();
  const { call } = await importFunctions();
  // Firebase sends an undefined field as null, which the server refuses; JSON leaves it out.
  return call<T>(name, JSON.parse(JSON.stringify(data ?? null)));
}

/** For tests against the Auth emulator, which accepts an unsigned JSON id token. */
export async function signInForEmulator(email: string, name: string): Promise<void> {
  if (!isEmulatorMode()) throw new AuthError('unavailable');
  const auth = await load();
  await auth.signInWithIdToken(JSON.stringify({ sub: email, email, email_verified: true, name }));
}
