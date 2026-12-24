import { Platform } from 'react-native';

import { isEmulatorMode } from './emulator';

const mockConnect = jest.fn();
jest.mock('firebase/app', () => ({ getApps: () => [], initializeApp: jest.fn((o) => o) }));
jest.mock('firebase/firestore/lite', () => {
  const db = {};
  return { getFirestore: () => db, connectFirestoreEmulator: mockConnect };
});

const env = { ...process.env };
const globals = globalThis as unknown as { __DEV__: boolean; location?: { hostname: string } };
const { __DEV__: dev, location } = globals;

function set(os: string, hostname: string | undefined, isDev: boolean, flag = '1') {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
  globals.location = hostname === undefined ? undefined : { hostname };
  globals.__DEV__ = isDev;
  Object.assign(process.env, env, { EXPO_PUBLIC_FIREBASE_EMULATORS: flag });
}

afterEach(() => {
  Object.assign(process.env, env);
  globals.__DEV__ = dev;
  globals.location = location;
});

describe('isEmulatorMode', () => {
  it.each([
    ['android', undefined, true],
    ['web', 'example.web.app', true],
    ['web', 'localhost', false],
    ['web', '127.0.0.1', false],
  ])('is on for %s at %s (dev: %s)', (os, hostname, isDev) => {
    set(os, hostname, isDev);
    expect(isEmulatorMode()).toBe(true);
  });

  it.each([
    ['web', 'example.web.app'],
    ['web', 'localhost.example.com'],
    ['android', undefined],
    ['android', 'localhost'],
  ])('is refused in production for %s at %s', (os, hostname) => {
    set(os, hostname, false);
    expect(isEmulatorMode()).toBe(false);
  });

  it('is off without the flag, even in development on localhost', () => {
    set('web', 'localhost', true, '');
    expect(isEmulatorMode()).toBe(false);
  });
});

describe('getDb', () => {
  const load = () => {
    let firebase!: typeof import('../data/firebase');
    jest.isolateModules(() => {
      firebase = require('../data/firebase');
    });
    return firebase;
  };
  const configure = () => {
    process.env.EXPO_PUBLIC_FIREBASE_API_KEY = 'key';
    process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID = 'demo-project';
    process.env.EXPO_PUBLIC_FIREBASE_APP_ID = 'app';
  };

  beforeEach(() => mockConnect.mockClear());

  it('sets the auth domain and leaves Firestore alone normally', () => {
    set('ios', undefined, false, '');
    configure();
    const firebase = load();
    firebase.getDb();
    expect(firebase.getFirebaseApp()).toMatchObject({
      authDomain: 'demo-project.firebaseapp.com',
    });
    expect(mockConnect).not.toHaveBeenCalled();
  });

  it('connects to the local emulator once', () => {
    set('web', 'localhost', true);
    // isolateModules gets its own react-native; __DEV__ is what decides here.
    configure();
    const firebase = load();
    firebase.getDb();
    firebase.getDb();
    expect(mockConnect).toHaveBeenCalledTimes(1);
    expect(mockConnect).toHaveBeenCalledWith(expect.anything(), '127.0.0.1', 8080);
  });
});
