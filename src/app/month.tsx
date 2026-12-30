import { Stack } from 'expo-router';

import { MonthScreen } from '../features/month/MonthScreen';

export default function MonthRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Month timetable' }} />
      <MonthScreen />
    </>
  );
}
