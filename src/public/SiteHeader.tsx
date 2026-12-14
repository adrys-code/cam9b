import { PublicHeader } from './PublicHeader';

/** The sticky paper header on top of every page but the home page (which scrolls a top strip above it). */
export function SiteHeader() {
  return <PublicHeader />;
}

/** Stack screen options: the home page draws the header inside its own scroll view. */
export function headerOptionsFor(routeName: string): { headerShown: boolean; header?: () => React.ReactNode } {
  if (routeName === '(public)/index') return { headerShown: false };
  return { headerShown: true, header: () => <SiteHeader /> };
}
