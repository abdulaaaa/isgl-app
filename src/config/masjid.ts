/**
 * The masjid this build serves. Kept in one object so multi-masjid support
 * later is a config change, not a refactor.
 *
 * Coordinates: OpenStreetMap node for "Islamic Society of Greater Lafayette",
 * 1022 1st Street, West Lafayette, IN 47906 (geocoded 2026-12-23).
 * Time zone: as reported by the Masjidal API (`data.timezone`).
 */
export const MASJID = {
  id: 'isgl',
  name: 'Islamic Society of Greater Lafayette',
  shortName: 'ISGL',
  address: '1022 1st Street, West Lafayette, IN 47906',
  latitude: 40.4254656,
  longitude: -86.9187807,
  timeZone: 'America/Indiana/Indianapolis',
} as const;

export type MasjidConfig = typeof MASJID;
