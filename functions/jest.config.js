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
      testPathIgnorePatterns: ['/node_modules/', '\\.rules\\.test\\.ts$'],
    },
    // Firestore rules tests: run via `npm run test:rules` (starts the emulator).
    { ...base, displayName: 'rules', testMatch: ['**/*.rules.test.ts'] },
  ],
};
