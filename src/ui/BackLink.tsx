import { Link, type Href } from 'expo-router';

import { colors, fonts, tracking } from '@/theme/tokens';

// One style object (not an array): expo-router's Link writes web styles straight to the <a>.
const onDark = { fontFamily: fonts.mono, fontSize: 12, letterSpacing: tracking(12, 0.12), textTransform: 'uppercase', color: colors.paper, textDecorationLine: 'none' } as const;
const onPaper = { ...onDark, color: colors.ink } as const;

/** "← Calendari" at the top of detail pages. */
export function BackLink({ href, label, tone = 'dark' }: { href: string; label: string; tone?: 'dark' | 'paper' }) {
  return (
    <Link href={href as Href} style={tone === 'dark' ? onDark : onPaper}>
      {`← ${label}`}
    </Link>
  );
}
