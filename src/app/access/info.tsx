// This information used to have pages of its own. Old links open the same thing on Services.
import { Redirect, useLocalSearchParams } from 'expo-router';

import { INFO_PAGES } from '../../features/info/words';

export default function InfoRoute() {
  const { page } = useLocalSearchParams<{ page?: string }>();
  const open = INFO_PAGES.find((p) => p === page);
  return <Redirect href={open ? { pathname: '/access', params: { open } } : '/access'} />;
}
