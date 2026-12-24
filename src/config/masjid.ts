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
  mapsUrl:
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent('1022 1st Street, West Lafayette, IN 47906'),
  latitude: 40.4254656,
  longitude: -86.9187807,
  timeZone: 'America/Indiana/Indianapolis',
  contact: {
    email: 'admin@masjidisgl.org',
    phoneDisplay: '(765) 233-2878',
    phoneE164: '+17652332878',
    whatsappGroup: 'https://chat.whatsapp.com/JMx34hO6ULKJ9UBfGJNoxs',
    facebookGroup: 'https://www.facebook.com/groups/isglmasjid',
    instagram: 'https://www.instagram.com/isgllafayette/',
    youtube: 'https://www.youtube.com/@ISGL',
    website: 'https://www.masjidisgl.org/index',
  },
  sourceCode: 'https://github.com/abdulaaaa/isgl-app',
} as const;

export type MasjidConfig = typeof MASJID;
