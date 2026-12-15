import { Link, type Href } from 'expo-router';

import { colors, fonts, tracking } from '@/theme/tokens';

// One style object, not an array: expo-router's Link writes web styles straight to the <a>.
const style = {
  fontFamily: fonts.mono,
  fontSize: 11,
  lineHeight: 18,
  letterSpacing: tracking(11, 0.1),
  textTransform: 'uppercase',
  color: colors.ink,
  textDecorationLine: 'none',
  borderBottomWidth: 1,
  borderBottomColor: colors.ink,
  alignSelf: 'flex-start',
  // Taller tap target that takes no room: grown upwards only, so the underline stays put.
  paddingTop: 12,
  marginTop: -12,
} as const;

/** Small mono underlined link ("He oblidat la contrasenya", "← Torna"). */
export function TextLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href as Href} style={style}>
      {label}
    </Link>
  );
}
