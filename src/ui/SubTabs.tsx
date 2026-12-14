import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space, tracking } from '@/theme/tokens';

export type SubTab<T extends string> = {
  value: T;
  label: string;
  /** A count that needs attention (e.g. overdue returns): a small danger pill after the label. */
  badge?: number;
  /** Spoken label when there is a badge ("Reserves, 2 vençudes"). */
  badgeLabel?: string;
};

/**
 * A page's own section switcher, one level below the admin tabs: mono uppercase labels on a
 * hairline rule, the active one in ink with the header's mustard underline. Pressing a tab calls
 * `onChange`; the page keeps the choice (e.g. in a search param).
 */
export function SubTabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  /** Accessible name of the tab list. */
  label: string;
  tabs: SubTab<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.row} accessibilityRole="tablist" accessibilityLabel={label}>
      {tabs.map((tab) => {
        const active = tab.value === value;
        const badge = tab.badge ?? 0;
        return (
          <Pressable
            key={tab.value}
            accessibilityRole="tab"
            accessibilityLabel={badge > 0 && tab.badgeLabel ? tab.badgeLabel : tab.label}
            accessibilityState={{ selected: active }}
            // react-native-web drops accessibilityState.selected for tabs: aria-selected reaches the DOM.
            aria-selected={active}
            testID={`subtab-${tab.value}`}
            onPress={() => onChange(tab.value)}
            style={active ? styles.tabActive : styles.tab}
          >
            <Text style={active ? styles.textActive : styles.text}>{tab.label}</Text>
            {badge > 0 ? <Text style={styles.badge}>{badge}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const tab = {
  minHeight: 44,
  flexDirection: 'row',
  alignItems: 'center',
  gap: 6,
  paddingHorizontal: 2,
  borderBottomWidth: 2,
  borderBottomColor: 'transparent',
  // Sits on the row's hairline so the mustard underline replaces it.
  marginBottom: -1,
} as const;

const text = {
  fontFamily: fonts.mono,
  fontSize: 12,
  lineHeight: 18,
  letterSpacing: tracking(12, 0.12),
  textTransform: 'uppercase',
  color: colors.muted,
} as const;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  tab,
  tabActive: { ...tab, borderBottomColor: colors.mustard },
  text,
  textActive: { ...text, color: colors.ink, fontFamily: fonts.monoMedium },
  badge: {
    fontFamily: fonts.mono,
    fontSize: 10,
    lineHeight: 16,
    minWidth: 18,
    paddingHorizontal: 5,
    textAlign: 'center',
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.danger,
    color: colors.paper,
  },
});
