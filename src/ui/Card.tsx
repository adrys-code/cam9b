import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';

import { colors, radius, space } from '@/theme/tokens';

/** Paper-raised box with a 1px ink border, `radius.panel` corners, no shadow: panels, form groups. */
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={{ backgroundColor: colors.paperRaised, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.panel, overflow: 'hidden', padding: space.lg, gap: space.md, ...style }}>
      {children}
    </View>
  );
}
