import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { colors, fonts, radius, tracking } from '@/theme/tokens';

type Option<T extends string> = { value: T; label: string; count?: number };

/**
 * Pill radio group (filters, views, form choices). `inline` puts the mono label on the same row
 * as the pills, as in the calendar filter bar.
 */
export function SegmentedChoice<T extends string>({
  label,
  options,
  value,
  onChange,
  inline = false,
  hideLabel = false,
}: {
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
  inline?: boolean;
  /** The label stays the group's accessible name but is not drawn (the question is already above). */
  hideLabel?: boolean;
}) {
  return (
    <View style={inline ? styles.wrapInline : styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {hideLabel ? null : <Text style={[styles.label, inline && styles.labelInline]}>{label}</Text>}
      <View style={inline ? styles.rowInline : styles.row}>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityLabel={o.label}
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(o.value)}
              style={[styles.option, selected && styles.selected]}
            >
              <Text style={[styles.optionText, selected && styles.selectedText]}>
                {o.label}
                {o.count !== undefined ? <Text style={styles.count}>{` ${o.count}`}</Text> : null}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const mono = { fontFamily: fonts.mono, fontSize: 12, letterSpacing: tracking(12, 0.1), textTransform: 'uppercase' } as const;

// The filter pill: 1 px ink border, ink fill with paper text when selected. 44 px tall: a tap target.
const pill = {
  minHeight: 44,
  paddingHorizontal: 14,
  justifyContent: 'center',
  borderRadius: radius.pill,
  borderWidth: 1,
  borderColor: colors.ink,
  backgroundColor: 'transparent',
} as const;
const pillText = { ...mono, color: colors.ink } as const;

/**
 * The filter pill as one flat style, for links (expo-router `Link` takes a single style object):
 * container and text together, vertically centred with padding and line height.
 */
export function pillStyle(selected: boolean): TextStyle {
  return {
    ...pill,
    ...pillText,
    paddingVertical: 13,
    lineHeight: 16,
    ...(selected ? { backgroundColor: colors.ink, color: colors.paper } : null),
  };
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  wrapInline: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, flexShrink: 1, maxWidth: '100%' },
  label: { ...mono, fontSize: 11, color: colors.muted },
  labelInline: { marginRight: 6 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  // Shrinks to the remaining width so the pills wrap instead of overflowing on phones.
  rowInline: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', flexShrink: 1, minWidth: 0 },
  option: pill,
  selected: { backgroundColor: colors.ink },
  optionText: pillText,
  selectedText: { color: colors.paper },
  count: { opacity: 0.6 },
});
