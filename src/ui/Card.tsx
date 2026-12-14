import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';

import { colors, space } from '@/theme/tokens';

/** Paper-raised box with a 1px ink border, square corners, no shadow: asides, panels, form groups. */
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={{ backgroundColor: colors.paperRaised, borderWidth: 1, borderColor: colors.ink, padding: space.lg, gap: space.md, ...style }}>
      {children}
    </View>
  );
}
