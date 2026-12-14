import { colors } from '@/theme/tokens';

import { PublicHeader } from './PublicHeader';
import { Section } from './Section';

/** The green band with logo, wordmark and menu, on top of every page but the home page. */
export function SiteHeader() {
  return (
    <Section style={{ backgroundColor: colors.primary }}>
      <PublicHeader />
    </Section>
  );
}

/** Stack screen options: the home page draws the header inside its hero. */
export function headerOptionsFor(routeName: string): { headerShown: boolean; header?: () => React.ReactNode } {
  if (routeName === '(public)/index') return { headerShown: false };
  return { headerShown: true, header: () => <SiteHeader /> };
}
