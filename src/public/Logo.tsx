import { Image, type ImageStyle } from 'react-native';

import { colors } from '@/theme/tokens';

/** The club logo (black on transparent). `onDark` tints it paper for ink backgrounds and photos. */
export function Logo({ size, onDark = false, label, style, testID }: { size: number; onDark?: boolean; label?: string; style?: ImageStyle; testID?: string }) {
  return (
    <Image
      testID={testID}
      source={require('../../assets/logo.png')}
      accessibilityLabel={label}
      accessibilityIgnoresInvertColors
      aria-hidden={label ? undefined : true}
      resizeMode="contain"
      style={{ width: size, height: size, ...(onDark ? { tintColor: colors.paper } : null), ...style }}
    />
  );
}
