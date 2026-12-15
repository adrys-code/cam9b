// Which parts of the site header (src/public/PublicHeader.tsx) sit in its bar at a given window
// width. Pure, so the breakpoints are unit-tested (docs/DESIGN.md, "Site chrome").

/** From this width the nav links sit in the bar, between the brand and the account controls. */
export const HEADER_ONE_ROW = 1180;
/** From this width the compact bar has room for the wordmark, Entrar and the CTA. */
export const HEADER_ROOMY = 600;
/** From this width a signed-in phone bar still fits the CTA beside the avatar. */
export const HEADER_CTA_SIGNED_IN = 420;

export type HeaderLayout = {
  /** `row`: links in the bar (desktop). `burger`: links in the menu panel behind a button. */
  nav: 'row' | 'burger';
  /** "CAM 9B" text next to the logo (the logo keeps the accessible name either way). */
  wordmark: boolean;
  /** Entrar in the bar (signed out); otherwise it moves into the menu panel. */
  login: boolean;
  /** The CTA ("Vull ser soci" / "+ Crear") in the bar; otherwise it moves into the menu panel. */
  cta: boolean;
};

/**
 * `width` is 0 before hydration (useViewportWidth), which gives the narrowest phone bar, so the
 * pre-rendered HTML matches the first client render. `signedIn` swaps Entrar for the avatar.
 */
export function headerLayout(width: number, signedIn: boolean): HeaderLayout {
  if (width >= HEADER_ONE_ROW) return { nav: 'row', wordmark: true, login: !signedIn, cta: true };
  if (width >= HEADER_ROOMY) return { nav: 'burger', wordmark: true, login: !signedIn, cta: true };
  // Phones: logo, language switch, the account (avatar) or the join CTA, and the menu button.
  return { nav: 'burger', wordmark: false, login: false, cta: signedIn ? width >= HEADER_CTA_SIGNED_IN : true };
}
