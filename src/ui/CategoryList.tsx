import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius } from '@/theme/tokens';

export type CategoryOption<T extends string> = { value: T; label: string; count: number };

/**
 * A catalogue sidebar's category filter (/material, /botiga on wide screens): one row per
 * category with its count, ink with paper text (count in mustard) when selected. A radio group
 * whose options read «Escalada, 9».
 */
export function CategoryList<T extends string>({
  label,
  options,
  value,
  onChange,
  optionLabel,
}: {
  label: string;
  options: CategoryOption<T>[];
  value: T;
  onChange: (v: T) => void;
  /** An option's accessible name; «Escalada, 9» by default. */
  optionLabel?: (c: CategoryOption<T>) => string;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((c) => {
        const on = c.value === value;
        return (
          <Pressable
            key={c.value}
            accessibilityRole="radio"
            accessibilityLabel={optionLabel ? optionLabel(c) : `${c.label}, ${c.count}`}
            accessibilityState={{ checked: on }}
            onPress={() => onChange(c.value)}
            style={on ? styles.catOn : styles.cat}
          >
            <Text style={on ? styles.textOn : styles.text}>{c.label}</Text>
            <Text style={on ? styles.countOn : styles.count}>{c.count}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const cat = {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 8,
  minHeight: 40,
  paddingHorizontal: 10,
  borderRadius: radius.control,
} as const;
const text = { flexShrink: 1, fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 20, color: colors.ink } as const;
const count = { fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, color: colors.muted } as const;

const styles = StyleSheet.create({
  cat,
  catOn: { ...cat, backgroundColor: colors.ink },
  text,
  textOn: { ...text, color: colors.paper },
  count,
  countOn: { ...count, color: colors.mustard },
});
