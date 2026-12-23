import '../notifications/backgroundTask'; // defines the top-up task at cold start; no registration here

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { QueryProvider } from '../data/QueryProvider';
import { useSkyState } from '../hooks/useSkyState';
import { useNotificationSync } from '../notifications/useNotificationSync';
import { useSettings } from '../state/settings';
import { fontMap, ThemeProvider, useTheme } from '../ui/theme';

function ThemedStack() {
  const { palette } = useTheme();
  return (
    <>
      <StatusBar style={palette.scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.background },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="jumuah"
          options={{
            headerShown: true,
            title: "Jumu'ah",
            headerTintColor: palette.ink,
            headerStyle: { backgroundColor: palette.background },
          }}
        />
      </Stack>
    </>
  );
}

function Shell() {
  const [fontsLoaded, fontError] = useFonts(fontMap);
  const appearance = useSettings((s) => s.appearance);
  const sky = useSkyState();
  useNotificationSync();
  // expo-splash-screen is not installed, so render nothing until the fonts are ready.
  if (!fontsLoaded && !fontError) return null;
  return (
    <ThemeProvider appearance={appearance} skyPhase={sky.phase}>
      <ThemedStack />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryProvider>
        <Shell />
      </QueryProvider>
    </SafeAreaProvider>
  );
}
