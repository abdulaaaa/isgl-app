import { AuthError, type AuthErrorCode } from './types';

const CANCELLED = [
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/user-cancelled',
  'SIGN_IN_CANCELLED',
];

const CODES: Record<string, AuthErrorCode> = {
  'auth/popup-blocked': 'popup-blocked',
  'auth/network-request-failed': 'network',
  'auth/operation-not-allowed': 'unavailable',
  'auth/unauthorized-domain': 'unavailable',
  // Android: no usable Play Services, or the OAuth client does not match the app's signature.
  PLAY_SERVICES_NOT_AVAILABLE: 'unavailable',
  DEVELOPER_ERROR: 'unavailable',
};

const codeOf = (error: unknown): string =>
  (error as { code?: string } | null | undefined)?.code ?? '';

export const isCancel = (error: unknown): boolean => CANCELLED.includes(codeOf(error));

export function toAuthError(error: unknown): AuthError {
  if (error instanceof AuthError) return error;
  // The Android library has no network code of its own; only the message says so.
  const network = error instanceof Error && /network/i.test(error.message);
  return new AuthError(CODES[codeOf(error)] ?? (network ? 'network' : 'unknown'), error);
}
