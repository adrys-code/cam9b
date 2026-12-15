import { StatusBar } from 'expo-status-bar';
import { useContext } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { colors } from '@/theme/tokens';

/**
 * The app draws edge to edge (Android 15+), so the site header would sit under the phone's clock
 * and icons. This ink band reserves that space above everything, with light icons on it. The web
 * needs nothing: the browser owns the top of the screen.
 */
export function StatusBarInset() {
  // The context, not useSafeAreaInsets: no provider (a bare test render) means no inset, not a throw.
  const top = useContext(SafeAreaInsetsContext)?.top ?? 0;
  if (Platform.OS === 'web') return null;
  return (
    <>
      <StatusBar style="light" />
      <View testID="status-bar-inset" style={{ height: top, backgroundColor: colors.ink }} />
    </>
  );
}
