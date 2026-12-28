// A day used to have a page of its own. Old links open it on the calendar.
import { Redirect, useLocalSearchParams } from 'expo-router';

import { linkedDate } from '../../features/day/DayTimes';

export default function DayRoute() {
  const date = linkedDate(useLocalSearchParams<{ date?: string }>().date);
  return <Redirect href={date ? { pathname: '/calendar', params: { date } } : '/calendar'} />;
}
