import type * as AuthModule from './index';

type Listener = (user: unknown) => void;

const mockLoaded = { auth: 0, functions: 0, google: 0 };
let mockListener: Listener = () => {};

const mockAuth = {
  initializeAuth: jest.fn((..._args: unknown[]) => ({ authStateReady: () => Promise.resolve() })),
  getAuth: jest.fn(),
  getReactNativePersistence: jest.fn((storage: unknown) => ({ storage })),
  onAuthStateChanged: jest.fn((_auth: unknown, listener: Listener) => {
    mockListener = listener;
    return () => {};
  }),
  connectAuthEmulator: jest.fn(),
  signInWithPopup: jest.fn((..._args: unknown[]) => Promise.resolve({})),
  signInWithCredential: jest.fn((..._args: unknown[]) => Promise.resolve({})),
  signInWithCustomToken: jest.fn((..._args: unknown[]) => Promise.resolve({})),
  signOut: jest.fn((..._args: unknown[]) => Promise.resolve()),
  credential: jest.fn((idToken: string) => ({ idToken })),
  setCustomParameters: jest.fn(),
};
const mockGoogle = {
  configure: jest.fn(),
  checkPlayServices: jest.fn(() => Promise.resolve()),
  presentExplicitSignIn: jest.fn(),
  signOut: jest.fn(() => Promise.resolve()),
};
const mockCallable = jest.fn((data: unknown) => Promise.resolve({ data: { echo: data } }));
const mockFunctions = {
  getFunctions: jest.fn((_app: unknown, region: string) => ({ region })),
  httpsCallable: jest.fn((_functions: unknown, _name: string) => mockCallable),
  connectFunctionsEmulator: jest.fn(),
};

jest.mock('./chunks', () => ({
  importClient: async () => require('./client'),
  importFunctions: async () => require('./functions'),
  importNativeGoogle: async () => require('./nativeGoogle'),
}));
jest.mock('firebase/app', () => ({
  getApps: () => [],
  initializeApp: (options: unknown) => ({ options }),
}));
jest.mock('firebase/firestore/lite', () => ({
  getFirestore: () => ({}),
  connectFirestoreEmulator: jest.fn(),
}));
jest.mock('firebase/auth', () => {
  mockLoaded.auth += 1;
  class GoogleAuthProvider {
    static credential = mockAuth.credential;
    setCustomParameters = mockAuth.setCustomParameters;
  }
  return {
    ...mockAuth,
    GoogleAuthProvider,
    indexedDBLocalPersistence: 'indexedDB',
    browserLocalPersistence: 'local',
    browserPopupRedirectResolver: 'popupResolver',
  };
});
jest.mock('firebase/functions', () => {
  mockLoaded.functions += 1;
  return mockFunctions;
});
jest.mock('react-native-nitro-google-signin', () => {
  mockLoaded.google += 1;
  return { GoogleOneTapSignIn: mockGoogle };
});

const env = { ...process.env };

function load(os: 'ios' | 'android' | 'web'): typeof AuthModule {
  jest.resetModules();
  const { Platform } = require('react-native');
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
  return require('./index');
}

const user = (uid: string) => ({
  uid,
  email: `${uid}@example.com`,
  emailVerified: true,
  displayName: 'Test',
});

const failWith = (code: string, message = code) => Object.assign(new Error(message), { code });

beforeEach(() => {
  jest.clearAllMocks();
  mockLoaded.auth = mockLoaded.functions = mockLoaded.google = 0;
  require('../state/storage').appStorage.clearAll();
  Object.assign(process.env, env, {
    EXPO_PUBLIC_FIREBASE_API_KEY: 'key',
    EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'demo-project',
    EXPO_PUBLIC_FIREBASE_APP_ID: 'app',
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: 'web-client-id',
    EXPO_PUBLIC_FIREBASE_EMULATORS: '',
  });
  mockGoogle.presentExplicitSignIn.mockResolvedValue({
    type: 'success',
    data: { idToken: 'google-id-token' },
  });
});

afterAll(() => {
  Object.assign(process.env, env);
});

describe('loading', () => {
  it('does not load any auth SDK just by being imported', () => {
    const auth = load('web');
    auth.signInAvailability();
    auth.onSignedOut(() => {});
    expect(mockLoaded).toEqual({ auth: 0, functions: 0, google: 0 });
  });
});

describe('web', () => {
  it('signs in with a popup that asks which account', async () => {
    const auth = load('web');
    await expect(auth.signInWithGoogle()).resolves.toBe('ok');
    expect(mockAuth.setCustomParameters).toHaveBeenCalledWith({ prompt: 'select_account' });
    expect(mockAuth.signInWithPopup).toHaveBeenCalledTimes(1);
    expect(mockAuth.initializeAuth).toHaveBeenCalledWith(expect.anything(), {
      persistence: ['indexedDB', 'local'],
      popupRedirectResolver: 'popupResolver',
    });
    expect(mockLoaded.google).toBe(0);
  });

  it('opens the popup within the tap once preloaded', async () => {
    const auth = load('web');
    await auth.preloadAuth();
    const pending = auth.signInWithGoogle();
    expect(mockAuth.signInWithPopup).toHaveBeenCalledTimes(1);
    await pending;
  });

  it.each(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'])(
    'treats %s as a silent cancel',
    async (code) => {
      mockAuth.signInWithPopup.mockRejectedValueOnce(failWith(code));
      await expect(load('web').signInWithGoogle()).resolves.toBe('cancelled');
    },
  );

  it.each([
    ['auth/popup-blocked', 'popup-blocked'],
    ['auth/network-request-failed', 'network'],
    ['auth/unauthorized-domain', 'unavailable'],
    ['auth/internal-error', 'unknown'],
  ])('maps %s to %s', async (firebaseCode, code) => {
    const auth = load('web');
    mockAuth.signInWithPopup.mockRejectedValueOnce(failWith(firebaseCode));
    const error = await auth.signInWithGoogle().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(auth.AuthError);
    expect(error).toMatchObject({ code });
  });
});

describe('Android', () => {
  it('passes the Google id token to Firebase', async () => {
    const auth = load('android');
    await expect(auth.signInWithGoogle()).resolves.toBe('ok');
    expect(mockGoogle.configure).toHaveBeenCalledWith({ webClientId: 'web-client-id' });
    expect(mockAuth.credential).toHaveBeenCalledWith('google-id-token');
    expect(mockAuth.signInWithCredential).toHaveBeenCalledWith(expect.anything(), {
      idToken: 'google-id-token',
    });
  });

  it('keeps the session in the app storage', async () => {
    await load('android').preloadAuth();
    const storage = mockAuth.getReactNativePersistence.mock.calls[0]?.[0] as {
      getItem(key: string): Promise<string | null>;
      setItem(key: string, value: string): Promise<void>;
      removeItem(key: string): Promise<void>;
    };
    const { appStorage } = require('../state/storage');
    await storage.setItem('k', 'v');
    expect(appStorage.getString('k')).toBe('v');
    await expect(storage.getItem('k')).resolves.toBe('v');
    await storage.removeItem('k');
    await expect(storage.getItem('k')).resolves.toBeNull();
  });

  it('treats a dismissed sheet as a silent cancel', async () => {
    mockGoogle.presentExplicitSignIn.mockResolvedValueOnce({ type: 'cancelled' });
    await expect(load('android').signInWithGoogle()).resolves.toBe('cancelled');
    expect(mockAuth.signInWithCredential).not.toHaveBeenCalled();
  });

  it('treats a thrown cancel as a silent cancel', async () => {
    mockGoogle.presentExplicitSignIn.mockRejectedValueOnce(failWith('SIGN_IN_CANCELLED'));
    await expect(load('android').signInWithGoogle()).resolves.toBe('cancelled');
  });

  it.each([
    [failWith('ONE_TAP_START_FAILED', 'A network error occurred'), 'network'],
    [failWith('auth/network-request-failed'), 'network'],
    [failWith('PLAY_SERVICES_NOT_AVAILABLE'), 'unavailable'],
    [failWith('DEVELOPER_ERROR'), 'unavailable'],
    [failWith('ONE_TAP_START_FAILED'), 'unknown'],
  ])('maps %s to %s', async (thrown, code) => {
    mockGoogle.presentExplicitSignIn.mockRejectedValueOnce(thrown);
    await expect(load('android').signInWithGoogle()).rejects.toMatchObject({ code });
  });

  it('is unavailable without a web client id', async () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    const auth = load('android');
    expect(auth.signInAvailability()).toBe('unavailable');
    await expect(auth.signInWithGoogle()).rejects.toMatchObject({ code: 'unavailable' });
    await auth.signOut();
    expect(mockLoaded.google).toBe(0);
  });

  it('signs out of Google and Firebase, even if Google fails', async () => {
    mockGoogle.signOut.mockRejectedValueOnce(failWith('SIGN_OUT_FAILED'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await load('android').signOut();
    warn.mockRestore();
    expect(mockGoogle.signOut).toHaveBeenCalled();
    expect(mockAuth.signOut).toHaveBeenCalled();
  });
});

describe('iOS', () => {
  it('sends people to the web app', async () => {
    const auth = load('ios');
    expect(auth.signInAvailability()).toBe('use-web');
    await expect(auth.signInWithGoogle()).rejects.toMatchObject({ code: 'unavailable' });
    await auth.signOut();
    expect(mockLoaded.google).toBe(0);
  });
});

describe('without Firebase settings', () => {
  it('is unavailable instead of crashing', async () => {
    delete process.env.EXPO_PUBLIC_FIREBASE_API_KEY;
    const auth = load('web');
    expect(auth.signInAvailability()).toBe('unavailable');
    await expect(auth.signInWithGoogle()).rejects.toMatchObject({ code: 'unavailable' });
  });
});

describe('onSignedOut', () => {
  it('runs on sign-out and on a change of account, not on sign-in or refresh', async () => {
    const auth = load('web');
    const cleared = jest.fn();
    const unsubscribe = auth.onSignedOut(cleared);
    await auth.preloadAuth();

    mockListener(null);
    mockListener(user('a'));
    mockListener(user('a'));
    expect(cleared).not.toHaveBeenCalled();
    mockListener(user('b'));
    expect(cleared).toHaveBeenCalledTimes(1);
    mockListener(null);
    expect(cleared).toHaveBeenCalledTimes(2);

    unsubscribe();
    mockListener(user('a'));
    mockListener(null);
    expect(cleared).toHaveBeenCalledTimes(2);
  });

  it('runs when the session ended while the app was closed', async () => {
    const first = load('web');
    await first.preloadAuth();
    mockListener(user('a'));

    // A new launch: fresh modules, same storage on disk.
    const uid = require('../state/storage').appStorage.getString('auth.uid');
    const second = load('web');
    require('../state/storage').appStorage.set('auth.uid', uid);

    const cleared = jest.fn();
    second.onSignedOut(cleared);
    await second.preloadAuth();
    mockListener(null);
    expect(cleared).toHaveBeenCalledTimes(1);
  });

  it('still runs the others when one callback throws', async () => {
    const auth = load('web');
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const cleared = jest.fn();
    auth.onSignedOut(() => {
      throw new Error('boom');
    });
    auth.onSignedOut(cleared);
    await auth.preloadAuth();
    mockListener(user('a'));
    mockListener(null);
    expect(cleared).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });
});

describe('callFunction', () => {
  it('leaves out fields that were not filled in, which Firebase would send as null', async () => {
    const auth = load('web');
    const { echo } = await auth.callFunction<{ echo: object }>('hello', { n: 1, note: undefined });
    expect(Object.keys(echo)).toEqual(['n']);
  });

  it('calls the us-central1 function and returns its data', async () => {
    const auth = load('web');
    await expect(auth.callFunction('hello', { n: 1 })).resolves.toEqual({ echo: { n: 1 } });
    expect(mockFunctions.getFunctions).toHaveBeenCalledWith(expect.anything(), 'us-central1');
    expect(mockFunctions.httpsCallable).toHaveBeenCalledWith(expect.anything(), 'hello');
    expect(mockAuth.initializeAuth).toHaveBeenCalled();
    expect(mockFunctions.connectFunctionsEmulator).not.toHaveBeenCalled();
  });
});

describe('emulators', () => {
  it('refuses the test sign-in outside emulator mode', async () => {
    const auth = load('web');
    await expect(auth.signInForEmulator('t@example.com', 'T')).rejects.toMatchObject({
      code: 'unavailable',
    });
    expect(mockAuth.signInWithCredential).not.toHaveBeenCalled();
  });

  it('connects auth and functions locally and signs a test user in', async () => {
    process.env.EXPO_PUBLIC_FIREBASE_EMULATORS = '1';
    const auth = load('web');
    await auth.signInForEmulator('t@example.com', 'T');
    await auth.callFunction('hello', null);
    expect(mockAuth.connectAuthEmulator).toHaveBeenCalledWith(
      expect.anything(),
      'http://127.0.0.1:9099',
    );
    expect(mockFunctions.connectFunctionsEmulator).toHaveBeenCalledWith(
      expect.anything(),
      '127.0.0.1',
      5001,
    );
    expect(JSON.parse(mockAuth.credential.mock.calls[0]?.[0] as string)).toEqual({
      sub: 't@example.com',
      email: 't@example.com',
      email_verified: true,
      name: 'T',
    });
  });
});

describe('an emailed code', () => {
  it.each(['ios', 'android', 'web'] as const)(
    'signs in with the server token on %s',
    async (os) => {
      await load(os).signInWithToken('token');
      expect(mockAuth.signInWithCustomToken).toHaveBeenCalledWith(expect.anything(), 'token');
    },
  );

  it('explains a failure like any other sign-in', async () => {
    mockAuth.signInWithCustomToken.mockRejectedValueOnce(failWith('auth/network-request-failed'));
    await expect(load('web').signInWithToken('t')).rejects.toMatchObject({ code: 'network' });
  });
});
