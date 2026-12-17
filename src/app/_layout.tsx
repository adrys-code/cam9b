import { getLocales } from 'expo-localization';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { AuthProvider } from '@/auth/AuthProvider';
import { applyStartupLanguage, initI18n, resolveLocale, startupLanguage } from '@/i18n';
import { PushNotifications } from '@/push/PushNotifications';
import { afterHydration, pinDocument, shouldHoldForFonts } from '@/lib/startup';
import { headerOptionsFor } from '@/public/SiteHeader';
import { SectionsProvider } from '@/sections/EditProvider';
import { CartDrawerHost } from '@/shop/CartDrawer';
import { CartProvider } from '@/shop/CartProvider';
import { EditingFrame, SectionDrawerHost } from '@/sections/SectionDrawer';
import { StatusBarInset } from '@/ui/StatusBarInset';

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
    if (Platform.OS === 'web') pinDocument(typeof document === 'undefined' ? undefined : document);
  }, []);

  useEffect(() => {
    // Pre-rendered in Catalan: a returning visitor's language is applied only once hydrated.
    afterHydration(Platform.OS, () => {
      applyStartupLanguage(Platform.OS, deviceLanguage()).catch(() => undefined);
    });
  }, []);

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);

  if (shouldHoldForFonts(Platform.OS, fontsLoaded)) return null;
  return (
    <AuthProvider>
      <CartProvider>
        <SectionsProvider>
          <View style={{ flex: 1 }}>
            <StatusBarInset />
            <EditingFrame>
              <Stack screenOptions={({ route }) => headerOptionsFor(route.name)} />
            </EditingFrame>
            <SectionDrawerHost />
            <CartDrawerHost />
            <PushNotifications />
          </View>
        </SectionsProvider>
      </CartProvider>
    </AuthProvider>
  );
}
