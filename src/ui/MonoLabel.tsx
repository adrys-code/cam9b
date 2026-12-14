import { Text, type TextProps, type TextStyle } from 'react-native';

import { colors, fonts, tracking } from '@/theme/tokens';

type Tone = 'ink' | 'muted' | 'paper' | 'mustard' | 'mustardLight';
const toneColor: Record<Tone, string> = {
  ink: colors.ink,
  muted: colors.muted,
  paper: colors.paper,
  mustard: colors.mustardText,
  mustardLight: colors.mustardLight,
};

/** IBM Plex Mono uppercase label: "(01) Qui som", meta lines, fact keys. */
export function MonoLabel({ tone = 'ink', size = 12, em = 0.14, style, ...rest }: TextProps & { tone?: Tone; size?: number; em?: number }) {
  const s: TextStyle = {
    fontFamily: fonts.mono,
    fontSize: size,
    lineHeight: Math.round(size * 1.5),
    letterSpacing: tracking(size, em),
    textTransform: 'uppercase',
    color: toneColor[tone],
  };
  return <Text {...rest} style={[s, style]} />;
}
