/* global describe, it, expect */
import { readFileSync } from 'fs';
import { join } from 'path';

import { WEB_GLYPHS } from './Icon.web';
import { ICONS } from './icons';

const root = process.cwd();
const symbols = JSON.parse(
  readFileSync(join(root, 'node_modules/expo-symbols/build/android/symbols.json'), 'utf8'),
);

/** Code points a TrueType font's cmap (format 4 subtable) maps to a real glyph, not glyph 0. */
function fontCodePoints(file) {
  const b = readFileSync(file);
  const tables = Array.from({ length: b.readUInt16BE(4) }, (_, i) => 12 + i * 16);
  const cmap = b.readUInt32BE(tables.find((o) => b.toString('latin1', o, o + 4) === 'cmap') + 8);
  const subtables = Array.from(
    { length: b.readUInt16BE(cmap + 2) },
    (_, i) => cmap + b.readUInt32BE(cmap + 4 + i * 8 + 4),
  );
  const t = subtables.find((o) => b.readUInt16BE(o) === 4);
  const segments = b.readUInt16BE(t + 6) / 2;
  const out = new Set();
  for (let i = 0; i < segments; i++) {
    const end = b.readUInt16BE(t + 14 + i * 2);
    const start = b.readUInt16BE(t + 16 + (segments + i) * 2);
    const delta = b.readUInt16BE(t + 16 + (segments * 2 + i) * 2);
    const offsetAt = t + 16 + (segments * 3 + i) * 2;
    const offset = b.readUInt16BE(offsetAt);
    for (let c = start; c <= end && c !== 0xffff; c++) {
      const raw = offset === 0 ? c : b.readUInt16BE(offsetAt + offset + (c - start) * 2);
      if (raw !== 0 && ((raw + delta) & 0xffff) !== 0) out.add(c);
    }
  }
  return out;
}

describe('web icon subset', () => {
  const names = Object.values(ICONS).map((i) => i.web);

  it('maps exactly the icons in use, to their Material Symbols code points', () => {
    expect(Object.keys(WEB_GLYPHS).sort()).toEqual([...names].sort());
    for (const n of names) expect(WEB_GLYPHS[n]).toBe(symbols[n]);
  });

  it('has every one of them in the bundled font', () => {
    const inFont = fontCodePoints(join(root, 'assets/fonts/icons-subset.ttf'));
    for (const n of names) expect([n, inFont.has(WEB_GLYPHS[n])]).toEqual([n, true]);
    // A neighbouring code point the subset leaves out must not count as present.
    expect(inFont.has(symbols.house)).toBe(false);
  });
});
