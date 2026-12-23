import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RawTimingsResponseSchema, type RawTimingsResponse } from '../src/masjidal';

export const loadFixture = (name = 'masjidal-2026-12.json'): RawTimingsResponse =>
  RawTimingsResponseSchema.parse(
    JSON.parse(readFileSync(join(__dirname, 'fixtures', name), 'utf8')),
  );

/** Behaves like the real API: returns only the requested days (Dec 2026 fixture). */
export function fixtureForRange(range: { start: string; end: string }): RawTimingsResponse {
  const raw = loadFixture();
  const timings = raw.data.timings.filter((_, i) => {
    const date = `2026-12-${String(i + 1).padStart(2, '0')}`;
    return date >= range.start && date <= range.end;
  });
  return {
    ...raw,
    data: { ...raw.data, timings },
  };
}
