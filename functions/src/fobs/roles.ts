export type FobManager = { uid: string; name: string };

/**
 * The manager behind a managerAccess/{uid} record, or null. The record is untrusted JSON, so only
 * real booleans count. The service dates are for display in the portal; `active` decides access.
 */
export function fobManager(access: unknown, uid: string): FobManager | null {
  if (typeof access !== 'object' || access === null) return null;
  const { active, keyFob, role, name } = access as Record<string, unknown>;
  if (active !== true || role === 'System Account') return null;
  if (role !== 'Super Admin' && keyFob !== true) return null;
  return { uid, name: (typeof name === 'string' && name.trim()) || 'Manager' };
}
