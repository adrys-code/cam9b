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
  // Keys are the fontFamily names in src/theme/tokens.ts (files and licences in assets/fonts).
  const [fontsLoaded] = useFonts({
    ArchivoDisplay: require('../../assets/fonts/ArchivoDisplay.ttf'),
    'ArchivoCondensed-ExtraBold': require('../../assets/fonts/ArchivoCondensed-ExtraBold.ttf'),
    'ArchivoCondensed-Bold': require('../../assets/fonts/ArchivoCondensed-Bold.ttf'),
    'Archivo-Regular': require('../../assets/fonts/Archivo-Regular.ttf'),
    'Archivo-SemiBold': require('../../assets/fonts/Archivo-SemiBold.ttf'),
    'InstrumentSerif-Regular': require('../../assets/fonts/InstrumentSerif-Regular.ttf'),
    'InstrumentSerif-Italic': require('../../assets/fonts/InstrumentSerif-Italic.ttf'),
    'IBMPlexMono-Regular': require('../../assets/fonts/IBMPlexMono-Regular.ttf'),
    'IBMPlexMono-Medium': require('../../assets/fonts/IBMPlexMono-Medium.ttf'),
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
