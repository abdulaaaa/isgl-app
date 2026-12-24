import { useLocalSearchParams } from 'expo-router';

import DetailScreen from '../../../features/access-admin/DetailScreen';

export default function ManageDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <DetailScreen key={id} requestId={id} />;
}
