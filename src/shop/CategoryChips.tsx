import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { colors, fonts, radius } from '@/theme/tokens';

export type CategoryChip = { value: string | null; label: string; count: number };

/**
 * The catalogue's category filter (the Botiga, and /material on phones): «Tot» and one pill per category, each with its count
 * («Roba 4»). One row that scrolls sideways on phones; 44 px tall pills. A radio group: the
 * selected pill is ink with its count in mustard.
 */
export function CategoryChips({
  chips,
  value,
  onChange,
  compact = false,
  label,
  chipLabel,
}: {
  chips: CategoryChip[];
  value: string | null;
  onChange: (v: string | null) => void;
  compact?: boolean;
  /** The group's accessible name (the shop's «Categories» by default). */
  label?: string;
  /** A pill's accessible name (the shop's «Roba, 4 productes» by default). */
  chipLabel?: (c: CategoryChip) => string;
}) {
  const { t } = useTranslation();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={label ?? t('shop.catalogue.categories')}
      contentContainerStyle={styles.row}
      testID="category-chips"
    >
      {chips.map((c) => {
        const selected = c.value === value;
        return (
          <Pressable
            key={c.value ?? ''}
            accessibilityRole="radio"
            accessibilityLabel={chipLabel ? chipLabel(c) : t('shop.catalogue.chip', { name: c.label, count: c.count })}
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(c.value)}
            style={[styles.chip, compact && styles.chipCompact, selected && styles.chipOn]}
            testID={`category-chip-${c.value ?? 'all'}`}
          >
            <Text style={[styles.label, compact && styles.labelCompact, selected && styles.labelOn]}>{c.label}</Text>
            <Text style={[styles.count, selected && styles.countOn]}>{c.count}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, paddingVertical: 2, paddingHorizontal: 2 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: 'transparent',
  },
  chipCompact: { paddingHorizontal: 13 },
  chipOn: { backgroundColor: colors.ink },
  label: { fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 20, color: colors.ink },
  labelCompact: { fontSize: 14 },
  labelOn: { color: colors.paper },
  count: { fontFamily: fonts.monoMedium, fontSize: 11, lineHeight: 16, color: colors.muted },
  countOn: { color: colors.mustard },
});
