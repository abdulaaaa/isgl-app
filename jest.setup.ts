// Reanimated needs a native runtime that Jest doesn't have; every test gets the light fake.
jest.mock('react-native-reanimated', () => require('./src/ui/sky/testMocks').reanimatedMock());
// expo-router's testing library re-mocks Reanimated with the package's own mock, which fails to
// load under Jest and leaves an empty module; serve the same fake there too.
jest.mock('react-native-reanimated/mock', () => require('./src/ui/sky/testMocks').reanimatedMock());
// Skia draws nothing in Jest; screens that sit on the gradient backdrop get the light fake.
jest.mock('@shopify/react-native-skia', () => require('./src/ui/sky/testMocks').skiaMock());
