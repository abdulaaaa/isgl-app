import { Stack } from 'expo-router';

import { VisitScreen } from '../../features/access/VisitScreen';

export default function VisitRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Plan a visit' }} />
      <VisitScreen />
    </>
  );
}
