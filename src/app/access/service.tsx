import { Redirect, Stack, useLocalSearchParams } from 'expo-router';

import { ServiceKindSchema } from '../../../shared/services';
import { SERVICES } from '../../features/access/rows';
import { ServiceScreen } from '../../features/access/ServiceScreen';

export default function ServiceRoute() {
  const kind = ServiceKindSchema.safeParse(useLocalSearchParams<{ kind?: string }>().kind);
  if (!kind.success) return <Redirect href="/access" />;
  return (
    <>
      <Stack.Screen
        options={{ title: SERVICES[kind.data === 'friday' ? 'general' : kind.data].label }}
      />
      <ServiceScreen key={kind.data} kind={kind.data} />
    </>
  );
}
