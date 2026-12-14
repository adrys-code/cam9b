import { Link, usePathname, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';

export const ADMIN_TABS = [
  { key: 'members', href: '/admin/members' },
  { key: 'requests', href: '/admin/requests' },
  { key: 'material', href: '/admin/material' },
] as const satisfies readonly { key: string; href: Href }[];

/** The admin area's section switcher, shown at the top of every admin page. */
export function AdminTabs() {
  const { t } = useTranslation();
  const pathname = usePathname();
  return (
    <View style={styles.row} accessibilityRole="tablist" accessibilityLabel={t('admin.tabs.label')}>
      {ADMIN_TABS.map((tab) => {
        // /admin itself shows the members section.
        const active = pathname === tab.href || (tab.key === 'members' && (pathname === '/admin' || pathname === '/admin/'));
        return (
          // One style object per Link: expo-router writes it straight onto the <a> on web.
          <Link
            key={tab.key}
            href={tab.href}
            role="tab"
            aria-selected={active}
            testID={`admin-tab-${tab.key}`}
            style={active ? styles.active : styles.tab}
          >
            {t(`admin.tabs.${tab.key}`)}
          </Link>
        );
      })}
    </View>
  );
}

const tab = {
  minHeight: 44,
  paddingHorizontal: space.md,
  paddingVertical: space.sm + 2,
  borderRadius: radius.pill,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surface,
  color: colors.body,
  fontFamily: fonts.bodyMedium,
  fontSize: 15,
} as const;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tab,
  active: { ...tab, backgroundColor: colors.primary, borderColor: colors.primary, color: colors.onPrimary },
});
