import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { useAuth } from '@/auth/AuthProvider';
import { useNowYear } from '@/events/useNowYear';
import { ImportUsers } from '@/admin/ImportUsers';
import { setRole, type AppRole } from '@/membership/adminMember';
import { MembershipError } from '@/membership/api';
import { listMembersWithFees, type MemberWithFee } from '@/membership/fees';
import { useLoader } from '@/lib/useLoader';
import { MemberCard } from '@/membership/MemberCard';
import { useViewportWidth } from '@/public/useWide';
import { space } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { SubTabs } from '@/ui/SubTabs';

type RoleTab = 'users' | 'members' | 'admins';
const ROLE_OF: Record<RoleTab, AppRole> = { users: 'user', members: 'member', admins: 'admin' };
const TABS: RoleTab[] = ['users', 'members', 'admins'];

/**
 * /admin/members: every account in three tabs (Usuaris, Socis, Admins), with quick role changes
 * under each card and the bulk sign-up from a CSV. The fees are marked in Tresoreria → Quotes;
 * the cards still show the current year's.
 */
export default function MembersScreen() {
  const { t } = useTranslation();
  const { profile, refreshProfile } = useAuth();
  const year = useNowYear();
  const fetchMembers = useCallback(
    (): Promise<MemberWithFee[]> => (year === undefined ? Promise.resolve([]) : listMembersWithFees(year)),
    [year],
  );
  const { data: members, reload } = useLoader(fetchMembers);
  const [tab, setTab] = useState<RoleTab>('members');
  const [query, setQuery] = useState('');
  const [importing, setImporting] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const changeRole = async (m: MemberWithFee, role: AppRole) => {
    const name = m.full_name || m.email;
    const key = role === 'admin' ? 'admin' : role === 'member' ? (m.role === 'admin' ? 'demoteAdmin' : 'member') : 'user';
    if (!(await confirm(t(`admin.people.confirm.${key}`, { name })))) return;
    setErrorKey(null);
    try {
      await setRole(m.id, role);
      reload();
      if (m.id === profile?.id) await refreshProfile();
    } catch (e) {
      setErrorKey(e instanceof MembershipError ? e.key : 'common.error');
    }
  };

  const counts = Object.fromEntries(TABS.map((k) => [k, members?.filter((m) => m.role === ROLE_OF[k]).length ?? 0])) as Record<RoleTab, number>;
  const needle = normalize(query.trim());
  const shown = members?.filter((m) => m.role === ROLE_OF[tab] && (!needle || normalize(`${m.full_name ?? ''} ${m.email}`).includes(needle)));
  const width = useViewportWidth();
  const columns = columnsFor(width);
  const narrow = cardWidth(width, columns) < CHIP_FULL;

  const actions = (m: MemberWithFee): { label: string; role: AppRole; variant: 'outline' | 'ghost' }[] => {
    if (m.role === 'user') return [{ label: t('admin.people.makeMember'), role: 'member', variant: 'outline' }];
    if (m.role === 'member')
      return [
        { label: t('admin.people.makeAdmin'), role: 'admin', variant: 'outline' },
        { label: t('admin.people.removeMember'), role: 'user', variant: 'ghost' },
      ];
    // Never yourself: the button would lock you out of this very page.
    return m.id === profile?.id ? [] : [{ label: t('admin.people.removeAdmin'), role: 'member', variant: 'ghost' }];
  };

  return (
    <Screen maxWidth={ADMIN_WIDTH}>
      <View style={styles.top}>
        <AdminTabs />
        <Title>{t('admin.membersTitle')}</Title>
        {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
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
        {tab !== 'users' ? <Body>{t('admin.people.feesMoved')}</Body> : null}
      </View>
      <View style={styles.grid}>
        {shown?.map((m) => (
          <View key={m.id} style={[styles.cell, { width: `${100 / columns}%` }]}>
            <MemberCard member={m} year={year} narrow={narrow} />
            <View style={styles.actions}>
              {actions(m).map((a) => (
                <Button
                  key={a.role}
                  label={a.label}
                  accessibilityLabel={t('admin.people.actionOf', { action: a.label, name: m.full_name || m.email })}
                  variant={a.variant}
                  compact
                  onPress={() => changeRole(m, a.role)}
                />
              ))}
            </View>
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
/** Cards under this width use the short fee chip. */
const CHIP_FULL = 200;
/** Screen side padding (space.lg each side). */
const SIDE = 2 * space.lg;

function contentWidth(width: number): number {
  return Math.min(width - SIDE, ADMIN_WIDTH);
}

/** 4 per row in the 720 px column, 3 on mid widths, 2 on phones (and before hydration, width 0). */
function columnsFor(width: number): number {
  return Math.min(4, Math.max(2, Math.floor((contentWidth(width) + GAP) / (CARD_MIN + GAP))));
}

/** Width of one card; negative before hydration (width 0), which also counts as narrow. */
function cardWidth(width: number, columns: number): number {
  return (contentWidth(width) - GAP * (columns - 1)) / columns;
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.xs, marginTop: space.xs },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -GAP / 2,
    rowGap: GAP,
  },
  cell: { paddingHorizontal: GAP / 2 },
});
