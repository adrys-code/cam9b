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
  variant = 'default',
}: {
  /** Accessible name of the tab list. */
  label: string;
  tabs: SubTab<T>[];
  value: T;
  onChange: (v: T) => void;
  /**
   * `page`: the page's main switch under its title (member /material): a full-width bar with
   * bigger labels and tap targets, a 3 px mustard underline, and the badge as a mustard count.
   */
  variant?: 'default' | 'page';
}) {
  const page = variant === 'page';
  const tabStyle = (active: boolean) => (page ? (active ? styles.pageTabActive : styles.pageTab) : active ? styles.tabActive : styles.tab);
  const textStyle = (active: boolean) => (page ? (active ? styles.pageTextActive : styles.pageText) : active ? styles.textActive : styles.text);
  return (
    <View style={page ? styles.pageRow : styles.row} accessibilityRole="tablist" accessibilityLabel={label}>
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
            style={tabStyle(active)}
          >
            <Text style={textStyle(active)}>{tab.label}</Text>
            {badge > 0 ? <Text style={page ? styles.count : styles.badge}>{badge}</Text> : null}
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

const pageTab = { ...tab, minHeight: 52, paddingHorizontal: 18, borderBottomWidth: 3, marginBottom: -1 } as const;
const pageText = { ...text, fontSize: 13, lineHeight: 18, letterSpacing: tracking(13, 0.1) } as const;

const styles = StyleSheet.create({
  pageRow: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'stretch', columnGap: space.sm, borderBottomWidth: 1, borderBottomColor: colors.ink },
  pageTab,
  pageTabActive: { ...pageTab, borderBottomColor: colors.mustard },
  pageText,
  pageTextActive: { ...pageText, color: colors.ink, fontFamily: fonts.monoMedium },
  count: {
    fontFamily: fonts.monoMedium,
    fontSize: 11,
    lineHeight: 17,
    minWidth: 20,
    paddingHorizontal: 6,
    textAlign: 'center',
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.mustard,
    color: colors.ink,
  },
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
