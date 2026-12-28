// Rebuilds the web fonts in assets/fonts from the full ones. Only needed when the fonts change:
//   npm install --no-save subset-font && node scripts/make-web-fonts.js
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
// Not a dependency of the app: installed just for this, as above.
// eslint-disable-next-line import/no-unresolved
const subsetFont = require('subset-font');

const root = process.cwd();
const source = join(root, 'node_modules/@expo-google-fonts/plus-jakarta-sans');
const WEIGHTS = ['200ExtraLight', '300Light', '400Regular', '500Medium', '600SemiBold'];
const RANGES = [
  [0x20, 0x7e], // Basic Latin
  [0xa0, 0x17f], // Latin-1 and Extended-A
  [0x1cd, 0x1dc],
  [0x218, 0x21b],
  [0x2b0, 0x331], // modifier letters (ʿ ʾ) and combining accents
  [0x1e00, 0x1e9f], // ḥ, ṣ, ṭ and the like
  [0x2000, 0x22ff], // punctuation, currency, arrows, maths
  [0x25a0, 0x26ff], // shapes and symbols
];
// tnum keeps the digits of the clock the same width.
const keepFeatures = ['tnum', 'kern', 'liga', 'calt', 'ccmp', 'mark', 'case', 'frac'];

const text = RANGES.flatMap(([from, to]) =>
  Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i)),
).join('');

async function main() {
  for (const weight of WEIGHTS) {
    const font = readFileSync(join(source, weight, `PlusJakartaSans_${weight}.ttf`));
    const out = await subsetFont(font, text, { targetFormat: 'woff2', keepFeatures });
    writeFileSync(join(root, 'assets/fonts', `PlusJakartaSans_${weight}.woff2`), out);
    console.log(`${weight}: ${font.length} -> ${out.length} bytes`);
  }
}
main();
