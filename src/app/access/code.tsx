import { Stack } from 'expo-router';

import { CodeScreen } from '../../features/access/CodeScreen';

export default function CodeRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Sign in by email' }} />
      <CodeScreen />
    </>
  );
}
