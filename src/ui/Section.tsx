import type { ComponentRef, ReactNode, Ref } from 'react';
import { View, type ViewStyle } from 'react-native';

import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, layout } from '@/theme/tokens';

type Props = {
  /** Becomes the DOM id on web (anchor links like /#qui-som). */
  id?: string;
  children: ReactNode;
  /** Outer, full-width band (background, borders). */
  style?: ViewStyle;
  /** The centred max-width column. */
  innerStyle?: ViewStyle;
  /** Vertical padding: 'section' = clamp(80px,10vw,140px); 'none' leaves it to innerStyle. */
  padded?: 'section' | 'none';
  /**
   * The separator between two paper sections: a 2px ink rule over the content column (not the
   * whole page), the same on every page.
   */
  rule?: boolean;
  testID?: string;
  /** The outer band, e.g. to measure where it sits on screen. */
  ref?: Ref<ComponentRef<typeof View>>;
  onLayout?: () => void;
};

/** Full-width band with a centred 1480px column and the design's fluid side padding. */
export function SectionContainer({ id, children, style, innerStyle, padded = 'none', rule = false, testID, ref, onLayout }: Props) {
  const width = useViewportWidth();
  const gutter = clamp(layout.gutter[0], layout.gutter[1], layout.gutter[2], width);
  const v = padded === 'section' ? clamp(layout.section[0], layout.section[1], layout.section[2], width) : 0;
  return (
    <View ref={ref} onLayout={onLayout} nativeID={id} testID={testID} style={style}>
      <View
        testID={rule ? 'section-rule' : undefined}
        style={{
          ...(rule
            ? // The rule spans the content only: the gutters become margins, so the border stops where the text does.
              { marginHorizontal: Math.max(gutter, (width - layout.maxWidth) / 2 + gutter), borderTopWidth: 2, borderTopColor: colors.ink }
            : { width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center', paddingHorizontal: gutter }),
          paddingVertical: v,
          ...innerStyle,
        }}
      >
        {children}
      </View>
    </View>
  );
}

/** Wrap-based auto-fit grid: children get `basis` px and grow, so it reflows to one column on phones. */
export function Grid({ children, gap = 24, rowGap, style }: { children: ReactNode; gap?: number; rowGap?: number; style?: ViewStyle }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: gap, rowGap: rowGap ?? gap, ...style }}>{children}</View>;
}

/** One auto-fit grid cell; `span` 2 for the design's grid-column: span 2. */
export function Cell({ children, basis, span = 1, style, testID }: { children: ReactNode; basis: number; span?: number; style?: ViewStyle; testID?: string }) {
  return <View testID={testID} style={{ flexGrow: span, flexShrink: 1, flexBasis: basis * span, minWidth: 0, ...style }}>{children}</View>;
}

/** Widest a photo card gets in a grid: three per row on desktop, and a lone card stays card-sized. */
export const PHOTO_CARD_MAX = 440;

/** The cell of every photo-card grid (archives, "more" bands, calendar archive): same basis and cap everywhere. */
export function PhotoCardCell({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <Cell basis={300} style={{ maxWidth: PHOTO_CARD_MAX }} testID={testID}>
      {children}
    </Cell>
  );
}
