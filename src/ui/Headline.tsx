import { Text, View, type ViewStyle } from 'react-native';

import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts, pageTop } from '@/theme/tokens';

/**
 * [min, vw, max] for each line, from the design's clamp() values. `hero`, `detail`, `detailLong`
 * and `page` are the page tops (`PageHero` / `PageHeader` in src/ui/PageTop.tsx pick them; pages
 * never do). `detail*` come from `pageTop.detail` in src/theme/tokens.ts.
 */
const SIZES = {
  hero: [[52, 8, 120], [40, 6, 96]],
  detail: pageTop.detail.headline,
  detailLong: pageTop.detail.headlineLong,
  page: [[48, 6.4, 112], [40, 5.2, 92]],
  section: [[52, 7.5, 124], [48, 6.5, 108]],
  band: [[44, 6, 96], [40, 5.4, 88]],
  cta: [[56, 8, 140], [52, 7, 120]],
  small: [[48, 0, 48], [44, 0, 44]],
} as const;

export type HeadlineSize = keyof typeof SIZES;
/** Background the headline sits on: sets the line colours. */
export type HeadlineTone = 'paper' | 'ink' | 'mustard';

const COLORS: Record<HeadlineTone, [string, string]> = {
  paper: [colors.ink, colors.mustardText],
  ink: [colors.paper, colors.mustardLight],
  mustard: [colors.ink, colors.ink],
};

type Props = {
  /** Archivo condensed uppercase. Empty = only the serif line (an editable section's emptied title). */
  line1: string;
  /** Instrument Serif italic in the accent colour. */
  line2?: string;
  size?: HeadlineSize;
  tone?: HeadlineTone;
  level?: 1 | 2 | 3;
  style?: ViewStyle;
};

/**
 * The two-line headline used on every page: line 1 condensed uppercase, line 2 serif italic.
 * Font sizes follow the viewport after hydration (phone sizes before, so the static HTML matches).
 */
export function Headline({ line1, line2, size = 'section', tone = 'paper', level = 2, style }: Props) {
  const width = useViewportWidth();
  const [a, b] = SIZES[size];
  const s1 = clamp(a[0], a[1], a[2], width);
  const s2 = clamp(b[0], b[1], b[2], width);
  const [c1, c2] = COLORS[tone];
  const label = [line1, line2].filter(Boolean).join(' ');
  return (
    <View accessible accessibilityRole="header" aria-level={level} accessibilityLabel={label} style={style}>
      {line1 ? (
        <Text style={{ fontFamily: fonts.display, fontSize: s1, lineHeight: Math.round(s1 * 0.9), color: c1, textTransform: 'uppercase' }}>
          {line1}
        </Text>
      ) : null}
      {line2 ? (
        <Text style={{ fontFamily: fonts.serifItalic, fontSize: s2, lineHeight: Math.round(s2 * 1.0), color: c2, letterSpacing: -s2 * 0.01 }}>
          {line2}
        </Text>
      ) : null}
    </View>
  );
}
