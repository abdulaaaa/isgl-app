import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore/lite';

export class FirebaseNotConfiguredError extends Error {
  constructor(missing: string[]) {
    super(`Firebase is not configured. Missing: ${missing.join(', ')}`);
    this.name = 'FirebaseNotConfiguredError';
  }
}

let app: FirebaseApp | undefined;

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
  app = getApps()[0] ?? initializeApp({ apiKey, projectId, appId });
  return app;
}

export function getDb(): Firestore {
  return getFirestore(getFirebaseApp());
}
