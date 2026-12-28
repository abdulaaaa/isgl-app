/**
 * Web copies of the fonts in fonts.ts, at half the download: WOFF2, cut down by
 * scripts/make-web-fonts.js to Latin letters (with the accents used to write Arabic names),
 * punctuation and symbols. Anything else falls back to the system font.
 */
const PlusJakartaSans_200ExtraLight = require('../../../assets/fonts/PlusJakartaSans_200ExtraLight.woff2');
const PlusJakartaSans_300Light = require('../../../assets/fonts/PlusJakartaSans_300Light.woff2');
const PlusJakartaSans_400Regular = require('../../../assets/fonts/PlusJakartaSans_400Regular.woff2');
const PlusJakartaSans_500Medium = require('../../../assets/fonts/PlusJakartaSans_500Medium.woff2');
const PlusJakartaSans_600SemiBold = require('../../../assets/fonts/PlusJakartaSans_600SemiBold.woff2');

export const fontMap = {
  PlusJakartaSans_200ExtraLight,
  PlusJakartaSans_300Light,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
};
