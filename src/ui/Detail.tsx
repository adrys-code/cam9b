import type { ReactNode } from 'react';
import { Platform, Text, View, type ViewStyle } from 'react-native';

import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts, radius } from '@/theme/tokens';
import { MonoLabel } from './MonoLabel';
import { Cell, Grid, SectionContainer } from './Section';

// Web: the aside follows the scroll (the site header sits outside the page's scroll view).
const sticky: ViewStyle = Platform.OS === 'web' ? ({ position: 'sticky', top: 24 } as unknown as ViewStyle) : {};

/** Detail page body: main column (2/3) and a sticky aside (1/3); one column on phones. */
export function DetailBody({ main, aside }: { main: ReactNode; aside: ReactNode }) {
  const width = useViewportWidth();
  const gap = clamp(40, 5, 80, width);
  return (
    <SectionContainer innerStyle={{ paddingVertical: clamp(56, 7, 104, width) }}>
      <Grid gap={gap} style={{ alignItems: 'flex-start' }}>
        <Cell basis={340} span={2} style={{ gap: clamp(48, 6, 80, width) }}>
          {main}
        </Cell>
        <Cell basis={340} style={sticky}>
          {aside}
        </Cell>
      </Grid>
    </SectionContainer>
  );
}

/** A numbered block of the main column: "(01) La sortida" + content. */
export function Block({ label, children, id }: { label: string; children: ReactNode; id?: string }) {
  return (
    <View nativeID={id} style={{ gap: 20 }}>
      <MonoLabel em={0.16}>{label}</MonoLabel>
      {children}
    </View>
  );
}

/**
 * Paper-raised aside with a 1px ink border and `radius.panel` corners (overflow hidden, so rows
 * and maps inside clip to them); children are AsideSection / Fact rows.
 */
export function Aside({ children }: { children: ReactNode }) {
  return (
    <View style={{ borderWidth: 1, borderColor: colors.ink, borderRadius: radius.panel, overflow: 'hidden', backgroundColor: colors.paperRaised }}>
      {children}
    </View>
  );
}

export function AsideSection({ children, last = false, style }: { children: ReactNode; last?: boolean; style?: ViewStyle }) {
  return <View style={{ padding: 24, gap: 10, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.ink, ...style }}>{children}</View>;
}

/** Key/value row of an aside: mono key, body value, hairline under it. */
export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 16, paddingVertical: 14, paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: colors.hairline }}>
      <MonoLabel size={11} em={0.12} tone="muted" style={{ width: 100, paddingTop: 2 }}>
        {label}
      </MonoLabel>
      <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.ink }}>{value}</Text>
    </View>
  );
}
