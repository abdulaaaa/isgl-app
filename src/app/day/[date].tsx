import { useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';

// Minimal stub so typed routes compile; task T15 replaces this with Day detail.
export default function DayScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Text accessibilityRole="header">{date}</Text>
    </View>
  );
}
