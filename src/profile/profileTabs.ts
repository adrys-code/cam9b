import type { Role } from '@/auth/AuthProvider';

/**
 * The profile's tabs (`?tab=`), in order. Extension point: the shop's «Comandes» tab goes between
 * «quota» and «avisos» (add it to PROFILE_TABS and to profileTabs, with its label in
 * profile.tabs.<id> and a pane in the profile screen).
 */
export const PROFILE_TABS = ['fitxa', 'quota', 'avisos', 'compte'] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number];

/**
 * The tabs that make sense for this person: «Quota» only for socis (admins are socis too) while
 * Tresoreria has a year open (`fee: false` hides it);
 * «Avisos» only when there is something to switch on this device (push on Android and the web;
 * admins always have their notice settings).
 */
export function profileTabs(role: Role, { push, fee = true }: { push: boolean; fee?: boolean }): ProfileTab[] {
  const member = (role === 'member' || role === 'admin') && fee;
  const notices = push || role === 'admin';
  return PROFILE_TABS.filter((tab) => (tab === 'quota' ? member : tab === 'avisos' ? notices : true));
}

/**
 * The tab to open: `?tab=` when it is one of this person's tabs; else «Quota» when coming back from
 * the payment page (`?pagament=`); else the first one (Fitxa).
 */
export function initialTab(tabs: ProfileTab[], tab: unknown, paymentResult: 'ok' | 'cancel' | undefined): ProfileTab {
  const asked = tabs.find((t) => t === tab);
  if (asked) return asked;
  if (paymentResult && tabs.includes('quota')) return 'quota';
  return tabs[0];
}
