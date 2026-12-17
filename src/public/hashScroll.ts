import { useEffect } from 'react';
import { Platform } from 'react-native';

import { findSection, notifyHash, takePendingSection } from './sectionLink';

/** When to place the section again after landing: the page grows as it hydrates (fonts, photos, the map). */
const SETTLE_STEPS_MS = [0, 150, 400, 800, 1500, 2500];
export const HASH_SETTLE_MS = SETTLE_STEPS_MS[SETTLE_STEPS_MS.length - 1];

type Env = {
  /** `location.hash`, e.g. "#on-som". */
  hash: string;
  scrollTo: (id: string) => void;
  /** setTimeout that returns its own cancel. */
  schedule: (fn: () => void, ms: number) => () => void;
};

/**
 * Scrolls to the hash's section now and again while the page settles: the browser jumps on load,
 * when the section is still higher up than it ends. Returns a cancel.
 */
export function followHash({ hash, scrollTo, schedule }: Env): () => void {
  const id = decodeURIComponent(hash.replace(/^#/, ''));
  if (!id) return () => undefined;
  const cancels = SETTLE_STEPS_MS.map((ms) => schedule(() => scrollTo(id), ms));
  return () => cancels.forEach((c) => c());
}

/**
 * Web: a link like /#on-som from another page lands on that section of this page, also on a later
 * hash change. «On som» pressed on another page navigates in the app and leaves the section in
 * `takePendingSection` (the router may not have written the hash yet). Stops as soon as the reader
 * scrolls by hand.
 */
export function useHashScroll() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    let cancel = () => undefined as void;
    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      return () => window.clearTimeout(id);
    };
    const scrollTo = (id: string) => {
      findSection(id)?.scrollIntoView({ block: 'start' });
      // By now the router has put the hash in the URL: the nav underline reads it again.
      notifyHash();
    };
    const follow = (hash = window.location.hash) => {
      cancel();
      cancel = followHash({ hash, scrollTo, schedule });
    };
    const onHashChange = () => follow();
    const stop = () => cancel();
    const pending = takePendingSection();
    follow(pending ? `#${pending}` : window.location.hash);
    window.addEventListener('hashchange', onHashChange);
    for (const e of ['wheel', 'touchstart', 'keydown'] as const) window.addEventListener(e, stop, { passive: true });
    return () => {
      cancel();
      window.removeEventListener('hashchange', onHashChange);
      for (const e of ['wheel', 'touchstart', 'keydown'] as const) window.removeEventListener(e, stop);
    };
  }, []);
}
