import { Text, View } from 'react-native';

import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts, layout } from '@/theme/tokens';
import { MonoLabel } from './MonoLabel';

export type Stat = { label: string; value: string };

/**
 * Row of mono key + big condensed value cells between 1px ink rules (outing stats, season totals).
 * Give it only the stats you have: never pad with dashes.
 */
export function StatsStrip({ stats, size = 'md' }: { stats: Stat[]; size?: 'md' | 'lg' }) {
  const width = useViewportWidth();
  if (stats.length === 0) return null;
  const valueSize = size === 'lg' ? clamp(40, 4, 64, width) : clamp(34, 3.4, 52, width);
  const pad = clamp(20, 2, 32, width);
  return (
    <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.ink }}>
      <View style={{ width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap' }}>
        {stats.map((s) => (
          <View
            key={s.label}
            style={{ flexGrow: 1, flexBasis: 180, paddingVertical: 22, paddingHorizontal: pad, borderRightWidth: 1, borderColor: colors.ink, gap: 8 }}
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
