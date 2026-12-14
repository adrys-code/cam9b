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
