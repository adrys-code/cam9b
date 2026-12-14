import { useWindowDimensions } from 'react-native';

export function useWide(breakpoint = 768): boolean {
  return useWindowDimensions().width >= breakpoint;
}
