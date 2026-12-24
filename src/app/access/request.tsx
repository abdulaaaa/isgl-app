import { Stack, useLocalSearchParams } from 'expo-router';

import { RequestScreen } from '../../features/access/RequestScreen';

export default function RequestRoute() {
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: 'Request a key fob' }} />
      <RequestScreen reason={reason === 'lost' ? 'lost' : 'new'} />
    </>
  );
}
