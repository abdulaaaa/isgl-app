import { router } from 'expo-router';
import { View } from 'react-native';

import { Button } from '../../ui/form';

/** To every day's times at once. */
export function MonthLink() {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
      <Button
        kind="secondary"
        role="link"
        icon="month"
        label="Prayer times for the month"
        onPress={() => router.push('/month')}
      />
    </View>
  );
}
