import { Link, type Href } from 'expo-router';

import { colors, fonts, tracking } from '@/theme/tokens';

// One style object (not an array): expo-router's Link writes web styles straight to the <a>.
// The padding/negative margin pair gives it a 40 px tap target without moving the layout.
const onDark = {
  fontFamily: fonts.mono,
  fontSize: 12,
  letterSpacing: tracking(12, 0.12),
  textTransform: 'uppercase',
  color: colors.paper,
  textDecorationLine: 'none',
  paddingVertical: 12,
  marginVertical: -12,
} as const;
const onPaper = { ...onDark, color: colors.ink } as const;

/** "← Calendari" at the top of detail pages. */
export function BackLink({ href, label, tone = 'dark' }: { href: string; label: string; tone?: 'dark' | 'paper' }) {
  return (
    <Link href={href as Href} style={tone === 'dark' ? onDark : onPaper}>
      {`← ${label}`}
    </Link>
  );
}
