// Only ever reached through import(), after Auth is set up so calls carry the signed-in user.
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';

import { getFirebaseApp } from '../data/firebase';
import { EMULATOR_HOST, isEmulatorMode } from './emulator';

let functions: ReturnType<typeof getFunctions> | undefined;

export async function call<T>(name: string, data: unknown): Promise<T> {
  if (!functions) {
    functions = getFunctions(getFirebaseApp(), 'us-central1');
    if (isEmulatorMode()) connectFunctionsEmulator(functions, EMULATOR_HOST, 5001);
  }
  const result = await httpsCallable<unknown, T>(functions, name)(data);
  return result.data;
}
