import { act, renderHook } from '@testing-library/react-native';

import { useAuth } from './index';

let mockListener: (user: unknown) => void = () => {};
const mockSubscribe = jest.fn((_auth: unknown, listener: (user: unknown) => void) => {
  mockListener = listener;
  return () => {};
});

jest.mock('./chunks', () => ({
  importClient: async () => require('./client'),
  importFunctions: async () => require('./functions'),
  importNativeGoogle: async () => require('./nativeGoogle'),
}));
jest.mock('firebase/app', () => ({ getApps: () => [], initializeApp: () => ({}) }));
jest.mock('firebase/auth', () => ({
  initializeAuth: () => ({}),
  getReactNativePersistence: () => ({}),
  onAuthStateChanged: (auth: unknown, listener: (user: unknown) => void) =>
    mockSubscribe(auth, listener),
}));

const env = { ...process.env };
beforeAll(() => {
  Object.assign(process.env, env, {
    EXPO_PUBLIC_FIREBASE_API_KEY: 'key',
    EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'demo-project',
    EXPO_PUBLIC_FIREBASE_APP_ID: 'app',
  });
});
afterAll(() => {
  Object.assign(process.env, env);
});

it('goes from loading to the signed-in user, subscribing to Firebase once', async () => {
  const first = await renderHook(() => useAuth());
  const second = await renderHook(() => useAuth());
  expect(first.result.current).toEqual({ status: 'loading' });
  await act(async () => {});

  await act(async () => mockListener(null));
  expect(first.result.current).toEqual({ status: 'signedOut' });

  await act(async () =>
    mockListener({ uid: 'u', email: 'u@example.com', emailVerified: false, displayName: null }),
  );
  const signedIn = {
    status: 'signedIn',
    user: { uid: 'u', email: 'u@example.com', emailVerified: false, name: null },
  };
  expect(first.result.current).toEqual(signedIn);
  expect(second.result.current).toEqual(signedIn);
  expect(mockSubscribe).toHaveBeenCalledTimes(1);

  await first.unmount();
  await second.unmount();
});
