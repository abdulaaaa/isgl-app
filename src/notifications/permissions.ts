import * as Notifications from 'expo-notifications';

export type PermissionState = 'granted' | 'denied' | 'undetermined';

interface PermissionResult {
  status: string;
  granted: boolean;
  canAskAgain: boolean;
}

export interface PermissionsApi {
  getPermissions(): Promise<PermissionResult>;
  requestPermissions(): Promise<PermissionResult>;
}

const defaultApi: PermissionsApi = {
  getPermissions: () => Notifications.getPermissionsAsync(),
  requestPermissions: () => Notifications.requestPermissionsAsync(),
};

const toState = (r: PermissionResult): PermissionState =>
  r.granted || r.status === 'granted'
    ? 'granted'
    : r.status === 'undetermined'
      ? 'undetermined'
      : 'denied';

/** Call only when the user turns notifications on; it may show the system prompt. */
export async function ensurePermission(api: PermissionsApi = defaultApi): Promise<PermissionState> {
  const current = await api.getPermissions();
  if (toState(current) === 'granted') return 'granted';
  if (!current.canAskAgain) return 'denied';
  return toState(await api.requestPermissions());
}
