import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { useNowYear } from '@/events/useNowYear';
import { ImportUsers } from '@/admin/ImportUsers';
import type { AppRole } from '@/membership/adminMember';
import { listMembersWithFees, type MemberWithFee } from '@/membership/fees';
import { useLoader } from '@/lib/useLoader';
import { MemberCard } from '@/membership/MemberCard';
import { useViewportWidth } from '@/public/useWide';
import { space } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Notice, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { Button } from '@/ui/Button';
import { SubTabs } from '@/ui/SubTabs';

type RoleTab = 'users' | 'members' | 'admins';
/** Who each tab lists: admins are socis too. */
const ROLES_OF: Record<RoleTab, AppRole[]> = { users: ['user'], members: ['member', 'admin'], admins: ['admin'] };
const TABS: RoleTab[] = ['users', 'members', 'admins'];

/**
 * /admin/members: every account in three tabs (Usuaris, Socis with the admins, Admins) and the
 * bulk sign-up from a CSV. Roles change on each person's page; fees are Tresoreria → Quotes.
 */
export default function MembersScreen() {
  const { t } = useTranslation();
  const year = useNowYear();
  const fetchMembers = useCallback(
    (): Promise<MemberWithFee[]> => (year === undefined ? Promise.resolve([]) : listMembersWithFees(year)),
    [year],
  );
  const { data: members, reload } = useLoader(fetchMembers);
  const [tab, setTab] = useState<RoleTab>('members');
  const [query, setQuery] = useState('');
  const [importing, setImporting] = useState(false);

  const counts = Object.fromEntries(TABS.map((k) => [k, members?.filter((m) => ROLES_OF[k].includes(m.role)).length ?? 0])) as Record<RoleTab, number>;
  const needle = normalize(query.trim());
  const shown = members?.filter((m) => ROLES_OF[tab].includes(m.role) && (!needle || normalize(`${m.full_name ?? ''} ${m.email}`).includes(needle)));
  const width = useViewportWidth();
  const columns = columnsFor(width);

  return (
    <Screen maxWidth={ADMIN_WIDTH}>
      <View style={styles.top}>
        <AdminTabs />
        <Title>{t('admin.membersTitle')}</Title>
        <View style={styles.row}>
          <Button
            label={t(importing ? 'admin.import.close' : 'admin.import.open')}
            variant="outline"
            compact
            onPress={() => setImporting((v) => !v)}
          />
        </View>
        {importing ? <ImportUsers onDone={reload} /> : null}
        <SubTabs label={t('admin.people.tabsLabel')} value={tab} onChange={setTab} tabs={TABS.map((k) => ({ value: k, label: t(`admin.people.${k}`, { count: counts[k] }) }))} />
        <TextField
          label={t('admin.search')}
          placeholder={t('admin.searchPlaceholder')}
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {shown?.length === 0 ? <Notice>{t('admin.people.empty')}</Notice> : null}
      </View>
      <View style={styles.grid}>
        {shown?.map((m) => (
          <View key={m.id} style={[styles.cell, { width: `${100 / columns}%` }]}>
            <MemberCard member={m} />
          </View>
        ))}
      </View>
    </Screen>
  );
}

/** Same column as the other admin tabs (requests, material). */
const ADMIN_WIDTH = 720;
const GAP = space.sm + space.xs;
/** Smallest card that still fits the avatar, name and pill. */
const CARD_MIN = 150;
/** Screen side padding (space.lg each side). */
const SIDE = 2 * space.lg;

function contentWidth(width: number): number {
  return Math.min(width - SIDE, ADMIN_WIDTH);
}

/** 4 per row in the 720 px column, 3 on mid widths, 2 on phones (and before hydration, width 0). */
function columnsFor(width: number): number {
  return Math.min(4, Math.max(2, Math.floor((contentWidth(width) + GAP) / (CARD_MIN + GAP))));
}

/** Name or email contains the query, ignoring case and accents. */
function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const styles = StyleSheet.create({
  top: { gap: space.lg },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -GAP / 2,
    rowGap: GAP,
  },
  cell: { paddingHorizontal: GAP / 2 },
});
