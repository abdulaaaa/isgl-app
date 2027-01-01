import '../notifications/backgroundTask'; // defines the top-up task at cold start; no registration here
import '../notifications/foreground'; // show reminders that arrive while the app is open

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { QueryProvider } from '../data/QueryProvider';
import { useSkyState } from '../hooks/useSkyState';
import { useNotificationSync } from '../notifications/useNotificationSync';
import { useSettings } from '../state/settings';
import { PageIn } from '../ui/motion/PageIn';
import { hideSplash } from '../ui/splash';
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
          animation: 'slide_from_right',
        }}
        screenLayout={({ children, route }) => (
          <PageIn first={route.name === '(tabs)'}>{children}</PageIn>
        )}
      >
        <Stack.Screen name="(tabs)" />
      </Stack>
    </>
  );
}

function Shell() {
  const [fontsLoaded, fontError] = useFonts(fontMap);
  const appearance = useSettings((s) => s.appearance);
  const purdue = useSettings((s) => s.purdue);
  const textSize = useSettings((s) => s.textSize);
  const sky = useSkyState();
  useNotificationSync();
  const ready = fontsLoaded || fontError !== null;
  useEffect(() => {
    if (ready) hideSplash();
  }, [ready]);
  // The splash screen covers this until the fonts are ready.
  if (!ready) return null;
  return (
    <ThemeProvider
      appearance={purdue ? 'purdue' : appearance}
      skyPhase={sky.phase}
      textSize={textSize}
    >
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
