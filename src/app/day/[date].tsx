import { useLocalSearchParams } from 'expo-router';

import DayScreen from '../../features/day/DayScreen';

export default function DayRoute() {
  const { date } = useLocalSearchParams<{ date: string }>();
  return <DayScreen date={Array.isArray(date) ? date[0] : date} />;
}
