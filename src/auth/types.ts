export type AuthUser = {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
};

export type AuthState =
  { status: 'loading' } | { status: 'signedOut' } | { status: 'signedIn'; user: AuthUser };

export type AuthErrorCode = 'network' | 'popup-blocked' | 'unavailable' | 'unknown';

export class AuthError extends Error {
  constructor(
    readonly code: AuthErrorCode,
    cause?: unknown,
  ) {
    super(`Sign-in failed: ${code}`, { cause });
    this.name = 'AuthError';
  }
}
