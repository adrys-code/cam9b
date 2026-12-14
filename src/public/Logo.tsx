import { Image, type ImageStyle } from 'react-native';

import { colors } from '@/theme/tokens';

/** The club logo (black on transparent). `onDark` tints it paper for ink backgrounds and photos. */
export function Logo({ size, onDark = false, label, style }: { size: number; onDark?: boolean; label?: string; style?: ImageStyle }) {
  return (
    <Image
      source={require('../../assets/logo.png')}
      accessibilityLabel={label}
      accessibilityIgnoresInvertColors
      aria-hidden={label ? undefined : true}
      resizeMode="contain"
      style={{ width: size, height: size, ...(onDark ? { tintColor: colors.paper } : null), ...style }}
    />
  );
}
