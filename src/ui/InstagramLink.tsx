import { Linking, Pressable } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';

import { colors } from '@/theme/tokens';

/** The usual Instagram glyph (outlined camera), drawn in one colour from the design tokens. */
export function InstagramGlyph({ size = 22, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg testID="instagram-glyph" width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <Rect x={2.5} y={2.5} width={19} height={19} rx={5.5} stroke={color} strokeWidth={1.8} />
      <Circle cx={12} cy={12} r={4.3} stroke={color} strokeWidth={1.8} />
      <Circle cx={17.4} cy={6.6} r={1.2} fill={color} />
    </Svg>
  );
}

/** Icon-only link to an Instagram profile; screen readers hear "Instagram @handle". */
export function InstagramLink({ url, handle, size = 22, color = colors.ink }: { url: string; handle: string; size?: number; color?: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Instagram @${handle}`}
      onPress={() => Linking.openURL(url)}
      // react-native-web renders href on a Pressable as a real <a>.
      {...({ href: url, hrefAttrs: { target: '_blank', rel: 'noopener' } } as object)}
      hitSlop={10}
      style={{ padding: 2 }}
    >
      <InstagramGlyph size={size} color={color} />
    </Pressable>
  );
}
