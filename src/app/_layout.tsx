import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { getLocales } from 'expo-localization';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { AuthProvider } from '@/auth/AuthProvider';
import { initI18n, loadStoredLanguage, resolveLocale, startupLanguage } from '@/i18n';
import { afterHydration, shouldHoldForFonts } from '@/lib/startup';
import { headerOptionsFor } from '@/public/SiteHeader';

export { RootErrorBoundary as ErrorBoundary } from '@/lib/AppErrorBoundary';

const deviceLanguage = () => resolveLocale(getLocales().map((l) => l.languageTag));
initI18n(startupLanguage(Platform.OS, getLocales().map((l) => l.languageTag)));
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_700Bold,
  });

  useEffect(() => {
    afterHydration(Platform.OS, () => {
      loadStoredLanguage().then((lang) => initI18n(lang ?? deviceLanguage()));
    });
  }, []);

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);

  if (shouldHoldForFonts(Platform.OS, fontsLoaded)) return null;
  return (
    <AuthProvider>
      <Stack screenOptions={({ route }) => headerOptionsFor(route.name)} />
    </AuthProvider>
  );
}
