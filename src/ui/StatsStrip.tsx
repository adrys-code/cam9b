import { Text, View } from 'react-native';

import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts, layout } from '@/theme/tokens';
import { MonoLabel } from './MonoLabel';

export type Stat = { label: string; value: string };

const CELL_MIN = 180;
/** Width of one uppercase display-font glyph, as a share of the font size (a bit generous). */
const GLYPH = 0.62;
const MIN_SIZE = 24;

/**
 * Font size for the values so the longest word fits its cell instead of breaking mid-word
 * ("MODERAD/A"). Cells share the row (flexBasis 180), so the width per cell depends on how many fit.
 */
export function fitStatValueSize({ values, viewport, base, pad }: { values: string[]; viewport: number; base: number; pad: number }): number {
  if (viewport <= 0 || values.length === 0) return base;
  const row = Math.min(viewport, layout.maxWidth);
  const perRow = Math.max(1, Math.min(values.length, Math.floor(row / CELL_MIN)));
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
  const pad = clamp(20, 2, 32, width);
  const base = size === 'lg' ? clamp(40, 4, 64, width) : clamp(34, 3.4, 52, width);
  const valueSize = fitStatValueSize({ values: stats.map((s) => s.value), viewport: width, base, pad });
  return (
    <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.ink }}>
      <View style={{ width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap' }}>
        {stats.map((s) => (
          <View
            key={s.label}
            style={{ flexGrow: 1, flexBasis: CELL_MIN, paddingVertical: 22, paddingHorizontal: pad, borderRightWidth: 1, borderColor: colors.ink, gap: 8 }}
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
  );
}
