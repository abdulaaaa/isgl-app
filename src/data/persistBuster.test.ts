import { SCHEMA_VERSION } from '../../shared/schema';

function loadBuster(demo: string | undefined): string {
  const prev = process.env.EXPO_PUBLIC_DEMO_SCHEDULE;
  if (demo === undefined) delete process.env.EXPO_PUBLIC_DEMO_SCHEDULE;
  else process.env.EXPO_PUBLIC_DEMO_SCHEDULE = demo;
  let buster = '';
  jest.isolateModules(() => {
    buster = (require('./persist') as typeof import('./persist')).PERSIST_BUSTER;
  });
  if (prev === undefined) delete process.env.EXPO_PUBLIC_DEMO_SCHEDULE;
  else process.env.EXPO_PUBLIC_DEMO_SCHEDULE = prev;
  return buster;
}

describe('PERSIST_BUSTER', () => {
  it('is the schema version for real data', () => {
    expect(loadBuster(undefined)).toBe(String(SCHEMA_VERSION));
  });
  it('differs in demo mode, so demo times are never shown as real ones', () => {
    expect(loadBuster('1')).not.toBe(String(SCHEMA_VERSION));
  });
});
