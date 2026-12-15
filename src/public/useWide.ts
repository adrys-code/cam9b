import { useSyncExternalStore } from 'react';
import { useWindowDimensions } from 'react-native';

import { useSectionEditing } from '@/sections/editContext';
import { drawerInset } from '@/sections/model';

const noopSubscribe = () => () => {};

// False while pre-rendering and during hydration, true afterwards. The static web
// export has no window (width 0), so anything that depends on the real width must
// wait until after hydration or React throws away the pre-rendered page (#418).
export function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

/**
 * The width the page is laid out in: the window, minus the section drawer while an admin edits a
 * section on a wide screen (the drawer pushes the page aside there, src/sections/SectionDrawer).
 */
function usePageWidth(): number {
  const { width } = useWindowDimensions();
  const { draft } = useSectionEditing();
  return width - drawerInset(width, draft !== null);
}

export function useWide(breakpoint = 768): boolean {
  const width = usePageWidth();
  return useHydrated() && width >= breakpoint;
}

/**
 * The page width once hydrated, 0 before (pre-render and the first client render), so sizes
 * computed with `clamp()` from src/theme/tokens start at their phone value everywhere. It is the
 * window width, except beside an open section drawer (`usePageWidth`).
 */
export function useViewportWidth(): number {
  const width = usePageWidth();
  return useHydrated() ? width : 0;
}
