import { Alert, Platform } from 'react-native';

/** Yes/no confirmation: the browser's confirm() on web, a native alert elsewhere. */
export function confirm(message: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(message));
  return new Promise((resolve) =>
    Alert.alert('', message, [
      { text: 'No', style: 'cancel', onPress: () => resolve(false) },
      { text: 'OK', style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }), // Android: back or a tap outside closes it.
  );
}
