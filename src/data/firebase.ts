import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore/lite';

import { EMULATOR_HOST, isEmulatorMode } from '../auth/emulator';

export class FirebaseNotConfiguredError extends Error {
  constructor(missing: string[]) {
    super(`Firebase is not configured. Missing: ${missing.join(', ')}`);
    this.name = 'FirebaseNotConfiguredError';
  }
}

let app: FirebaseApp | undefined;
let emulatorConnected = false;

/** Lazily initialises Firebase from EXPO_PUBLIC_* env. Throws FirebaseNotConfiguredError if unset. */
export function getFirebaseApp(): FirebaseApp {
  if (app) return app;
  const apiKey = process.env.EXPO_PUBLIC_FIREBASE_API_KEY;
  const projectId = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
  const appId = process.env.EXPO_PUBLIC_FIREBASE_APP_ID;
  const missing = [
    ['EXPO_PUBLIC_FIREBASE_API_KEY', apiKey],
    ['EXPO_PUBLIC_FIREBASE_PROJECT_ID', projectId],
    ['EXPO_PUBLIC_FIREBASE_APP_ID', appId],
  ]
    .filter(([, v]) => !v)
    .map(([k]) => k as string);
  if (missing.length > 0) throw new FirebaseNotConfiguredError(missing);
  app =
    getApps()[0] ??
    initializeApp({ apiKey, projectId, appId, authDomain: `${projectId}.firebaseapp.com` });
  return app;
}

export function getDb(): Firestore {
  const db = getFirestore(getFirebaseApp());
  if (!emulatorConnected && isEmulatorMode()) {
    connectFirestoreEmulator(db, EMULATOR_HOST, 8085);
    emulatorConnected = true;
  }
  return db;
}
