import { useSyncExternalStore } from 'react';
import { useWindowDimensions } from 'react-native';

const noopSubscribe = () => () => {};

// False while pre-rendering and during hydration, true afterwards. The static web
// export has no window (width 0), so anything that depends on the real width must
// wait until after hydration or React throws away the pre-rendered page (#418).
export function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

export function useWide(breakpoint = 768): boolean {
  const { width } = useWindowDimensions();
  return useHydrated() && width >= breakpoint;
}

/**
 * The window width once hydrated, 0 before (pre-render and the first client render), so sizes
 * computed with `clamp()` from src/theme/tokens start at their phone value everywhere.
 */
export function useViewportWidth(): number {
  const { width } = useWindowDimensions();
  return useHydrated() ? width : 0;
}
