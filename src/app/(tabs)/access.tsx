import { useLocalSearchParams } from 'expo-router';

import { AccessScreen } from '../../features/access/AccessScreen';
import { INFO_PAGES } from '../../features/info/words';

export default function AccessRoute() {
  const { open } = useLocalSearchParams<{ open?: string }>();
  return <AccessScreen asked={INFO_PAGES.find((p) => p === open)} />;
}
