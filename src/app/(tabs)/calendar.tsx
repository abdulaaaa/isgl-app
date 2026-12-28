import { useLocalSearchParams } from 'expo-router';

import { CalendarScreen } from '../../features/calendar/CalendarScreen';
import { linkedDate } from '../../features/day/DayTimes';

export default function CalendarRoute() {
  const asked = linkedDate(useLocalSearchParams<{ date?: string }>().date);
  // Keyed, so that following a link shows its day even when this tab is already open.
  return <CalendarScreen key={asked} asked={asked} />;
}
