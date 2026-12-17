import { router, type Href } from 'expo-router';
import { Platform } from 'react-native';

/**
 * Links to a section of the home page («On som» → /#on-som) on the web, kept inside the app: a plain
 * `href` made the browser load the whole site again from another page, and jump without scrolling on
 * the home page.
 */

/** Fired on `window` when the app itself changes the #hash: pushState fires no hashchange. */
export const HASH_EVENT = 'cam9b:hashchange';

const onWeb = () => Platform.OS === 'web' && typeof window !== 'undefined';

export function notifyHash() {
  if (onWeb() && typeof window.dispatchEvent === 'function') window.dispatchEvent(new Event(HASH_EVENT));
}

// The section asked for from another page, for the home page to land on once it has rendered
// (the router may not have written the new URL yet when its effects run).
let pendingSection: string | null = null;
export function takePendingSection(): string | null {
  const id = pendingSection;
  pendingSection = null;
  return id;
}

/**
 * The section on screen. The web stack keeps earlier screens in the DOM, hidden: after Home → Qui som
 * → «On som» there are two home pages, and the first `#on-som` is the hidden one.
 */
export function findSection(id: string): HTMLElement | null {
  const all = Array.from(document.querySelectorAll<HTMLElement>(`[id="${id}"]`));
  return all.find((el) => el.getClientRects().length > 0) ?? all[0] ?? null;
}

type ClickLike = {
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  defaultPrevented?: boolean;
};

/** A plain left click: Ctrl/Cmd/Shift/Alt-click (new tab or window) stays with the browser. */
export function isPlainClick(e?: ClickLike | null): boolean {
  if (!e) return true;
  if (e.defaultPrevented) return false;
  if (e.button != null && e.button !== 0) return false;
  return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
}

/**
 * Web: on the home page, scroll smoothly to the section and put it in the URL (the nav underline
 * follows); elsewhere, go home in the app and land on it there (see `useHashScroll`).
 */
export function goToSection(id: string, pathname: string): void {
  if (!onWeb()) return;
  if (pathname === '/') {
    const { pathname: path, search, hash } = window.location;
    // Same history state: the router keeps its entry (its id), only the hash changes.
    if (hash !== `#${id}`) window.history.pushState(window.history.state, '', `${path}${search}#${id}`);
    notifyHash();
    findSection(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  pendingSection = id;
  router.push(`/#${id}` as Href);
}
