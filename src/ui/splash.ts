import * as SplashScreen from 'expo-splash-screen';

// Runs as the app starts: keeps the native splash up until hideSplash, not just until first render.
void SplashScreen.preventAutoHideAsync().catch(() => {});

export function hideSplash() {
  SplashScreen.hide();
}
