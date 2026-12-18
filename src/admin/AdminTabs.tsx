import { Link, usePathname, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useLoader } from '@/lib/useLoader';
import { listPendingRequests } from '@/membership/api';
import { space } from '@/theme/tokens';
import { pillStyle } from '@/ui/Choice';

export const ADMIN_TABS = [
  // Grouped: people, money, then the rest.
  { key: 'members', href: '/admin/members' },
  { key: 'requests', href: '/admin/requests' },
  { key: 'treasury', href: '/admin/treasury' },
  { key: 'botiga', href: '/admin/botiga' },
  { key: 'material', href: '/admin/material' },
  { key: 'meetings', href: '/admin/meetings' },
] as const satisfies readonly { key: string; href: Href }[];

/**
 * The admin area's section switcher, shown at the top of every admin page. The requests tab shows
 * how many are waiting; the requests page passes its own list's count (`pending`) so it stays
 * current after approving or rejecting.
 */
export function AdminTabs({ pending }: { pending?: number } = {}) {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { data: requests } = useLoader(listPendingRequests);
  const waiting = pending ?? requests?.length ?? 0;
  return (
    <View style={styles.row} accessibilityRole="tablist" accessibilityLabel={t('admin.tabs.label')}>
      {ADMIN_TABS.map((tab) => {
        // /admin itself shows the members section; a member's page (/admin/members/<id>) stays under it.
        const active =
          pathname === tab.href ||
          pathname.startsWith(`${tab.href}/`) ||
          (tab.key === 'members' && (pathname === '/admin' || pathname === '/admin/'));
        return (
          // One style object per Link: expo-router writes it straight onto the <a> on web.
          // `replace`: switching section swaps the screen rather than stacking one per tap, so
          // Android's back button leaves the admin area instead of walking back through the tabs.
          <Link
            key={tab.key}
            href={tab.href}
            replace
            role="tab"
            aria-selected={active}
            testID={`admin-tab-${tab.key}`}
            style={active ? styles.active : styles.tab}
          >
            {tab.key === 'requests' && waiting > 0 ? `${t('admin.tabs.requests')} (${waiting})` : t(`admin.tabs.${tab.key}`)}
          </Link>
        );
      })}
    </View>
  );
}

// The design's filter pills (shared with SegmentedChoice), one flat object each.
const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tab: pillStyle(false),
  active: pillStyle(true),
});
