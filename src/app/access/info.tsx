import { Redirect, Stack, useLocalSearchParams } from 'expo-router';

import { InfoScreen } from '../../features/info/InfoScreen';
import { INFO_PAGES, PAGES } from '../../features/info/words';

export default function InfoRoute() {
  const asked = useLocalSearchParams<{ page?: string }>().page;
  const page = INFO_PAGES.find((p) => p === asked);
  if (!page) return <Redirect href="/access" />;
  return (
    <>
      <Stack.Screen options={{ title: PAGES[page].label }} />
      <InfoScreen key={page} page={page} />
    </>
  );
}
