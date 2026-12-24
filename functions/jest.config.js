/** @type {import('jest').Config} */
const base = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/test', '<rootDir>/../shared'],
};
module.exports = {
  projects: [
    // Unit tests: no emulator needed.
    {
      ...base,
      displayName: 'unit',
      testPathIgnorePatterns: ['/node_modules/', '\\.(rules|emulator)\\.test\\.ts$'],
    },
    // Firestore rules tests: run via `npm run test:rules` (starts the emulator).
    { ...base, displayName: 'rules', testMatch: ['**/*.rules.test.ts'] },
    // The key fob functions end to end: run via `npm run test:fobs` (starts all the emulators).
    { ...base, displayName: 'fobs', testMatch: ['**/*.emulator.test.ts'] },
  ],
};
