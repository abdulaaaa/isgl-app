/**
 * The masjid this build serves. Kept in one object so multi-masjid support
 * later is a config change, not a refactor.
 *
 * Coordinates: OpenStreetMap node for "Islamic Society of Greater Lafayette",
 * 1022 1st Street, West Lafayette, IN 47906 (geocoded 2026-12-23).
 * Time zone: as reported by the Masjidal API (`data.timezone`).
 */
export const MASJID = {
  name: 'Islamic Society of Greater Lafayette',
  shortName: 'ISGL',
  address: '1022 1st Street, West Lafayette, IN 47906',
  /** How to find the building and its entrances, in the words visitors need. */
  gettingHere: {
    corner: 'On the corner of Russell Street and 1st Street',
    womensEntrance: 'Enter from the other side of the courtyard.',
    mapUrl:
      'https://www.google.com/maps/dir/?api=1&destination=Islamic+Society+of+Greater+Lafayette%2C+1022+1st+Street%2C+West+Lafayette%2C+IN+47906',
  },
  latitude: 40.4254656,
  longitude: -86.9187807,
  timeZone: 'America/Indiana/Indianapolis',
  contact: {
    email: 'admin@masjidisgl.org',
    phoneDisplay: '(765) 233-2878',
    phoneE164: '+17652332878',
    website: 'https://www.masjidisgl.org/index',
  },
  /** ISGL keeps these details on its own website, so the app links there instead of repeating them. */
  pages: {
    nikah: 'https://www.masjidisgl.org/services/nikah',
    janazah: 'https://www.masjidisgl.org/services/janazah',
    welfare: 'https://www.masjidisgl.org/services/welfare',
  },
  sourceCode: 'https://github.com/abdulaaaa/isgl-app',
} as const;
