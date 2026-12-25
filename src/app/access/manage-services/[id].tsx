import { useLocalSearchParams } from 'expo-router';

import DetailScreen from '../../../features/services-admin/DetailScreen';

export default function ManageServiceRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <DetailScreen key={id} requestId={id} />;
}
