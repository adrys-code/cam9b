import { Text, View } from 'react-native';

import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts, layout } from '@/theme/tokens';
import { MonoLabel } from './MonoLabel';

export type Stat = { label: string; value: string };

/**
 * Per size: min cell width, vertical padding, horizontal padding [min, vw, max], value size
 * [min, vw, max] and label/value gap. `md` is the slim strip under detail-page heroes (part of
 * the page top: 3 cells per row on a 390 px phone); `lg` the season totals of /sortides.
 */
const SIZES = {
  md: { cell: 120, padV: 12, padH: [14, 1.6, 24], value: [24, 2.2, 34], gap: 4 },
  lg: { cell: 180, padV: 22, padH: [20, 2, 32], value: [40, 4, 64], gap: 8 },
} as const;
/** Width of one uppercase display-font glyph, as a share of the font size (a bit generous). */
const GLYPH = 0.62;
const MIN_SIZE = 24;

/**
 * Font size for the values so the longest word fits its cell instead of breaking mid-word
 * ("MODERAD/A"). Cells share the row (flexBasis 180), so the width per cell depends on how many fit.
 */
export function fitStatValueSize({
  values,
  viewport,
  base,
  pad,
  cellMin = SIZES.lg.cell,
}: {
  values: string[];
  viewport: number;
  base: number;
  pad: number;
  cellMin?: number;
}): number {
  if (viewport <= 0 || values.length === 0) return base;
  const row = Math.min(viewport, layout.maxWidth);
  const perRow = Math.max(1, Math.min(values.length, Math.floor(row / cellMin)));
  const cell = row / perRow - 2 * pad;
  const longest = Math.max(...values.flatMap((v) => v.split(/\s+/)).map((w) => w.length));
  return Math.max(MIN_SIZE, Math.min(base, Math.floor(cell / (longest * GLYPH))));
}

/**
 * Row of mono key + big condensed value cells between 1px ink rules (outing stats, season totals).
 * Give it only the stats you have: never pad with dashes.
 */
export function StatsStrip({ stats, size = 'md' }: { stats: Stat[]; size?: 'md' | 'lg' }) {
  const width = useViewportWidth();
  if (stats.length === 0) return null;
  const z = SIZES[size];
  const pad = clamp(z.padH[0], z.padH[1], z.padH[2], width);
  const base = clamp(z.value[0], z.value[1], z.value[2], width);
  const valueSize = fitStatValueSize({ values: stats.map((s) => s.value), viewport: width, base, pad, cellMin: z.cell });
  return (
    <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.ink }}>
      {/* Rules only BETWEEN cells: each cell draws its left and top rule and the grid is pulled
          1 px up/left under a clipping row, so no stray rule at the row ends (no "box" look on
          phones) and wrapped rows still get a rule between them. */}
      <View style={{ width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center', overflow: 'hidden' }}>
        <View testID="stats-grid" style={{ marginLeft: -1, marginTop: -1, flexDirection: 'row', flexWrap: 'wrap' }}>
          {stats.map((s) => (
            <View
              key={s.label}
              testID="stats-cell"
              style={{
                flexGrow: 1,
                flexBasis: z.cell,
                paddingVertical: z.padV,
                paddingHorizontal: pad,
                borderLeftWidth: 1,
                borderTopWidth: 1,
                borderColor: colors.ink,
                gap: z.gap,
              }}
            >
              <MonoLabel tone="muted" size={11}>
                {s.label}
              </MonoLabel>
              <Text style={{ fontFamily: fonts.display, fontSize: valueSize, lineHeight: Math.round(valueSize * 0.95), color: colors.ink, textTransform: 'uppercase' }}>
                {s.value}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}
