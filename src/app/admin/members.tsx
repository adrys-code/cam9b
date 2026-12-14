import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { useAuth } from '@/auth/AuthProvider';
import { useNowYear } from '@/events/useNowYear';
import { MembershipError } from '@/membership/api';
import { FeeYearPanel } from '@/membership/FeeYearPanel';
import { listFeeYears, listMembersWithFees, setFeeYear, type MemberWithFee } from '@/membership/fees';
import { useLoader } from '@/lib/useLoader';
import { MemberCard } from '@/membership/MemberCard';
import { useViewportWidth } from '@/public/useWide';
import { space } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { Toggle } from '@/ui/Toggle';

export default function MembersScreen() {
  const { t } = useTranslation();
  const { refreshProfile } = useAuth();
  const nowYear = useNowYear();
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const year = pickedYear ?? nowYear;
  const fetchMembers = useCallback(
    (): Promise<MemberWithFee[]> => (year === undefined ? Promise.resolve([]) : listMembersWithFees(year)),
    [year],
  );
  const { data: members, reload } = useLoader(fetchMembers);
  const { data: feeYears, reload: reloadYears } = useLoader(listFeeYears);
  const [onlyPending, setOnlyPending] = useState(false);
  const [query, setQuery] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>): Promise<boolean> => {
    setErrorKey(null);
    try {
      await fn();
      reload();
      await refreshProfile();
      return true;
    } catch (e) {
      setErrorKey(e instanceof MembershipError ? e.key : 'common.error');
      return false;
    }
  };
  const paidCount = members?.filter((m) => m.fee_paid_on).length ?? 0;
  const needle = normalize(query.trim());
  const shown = members?.filter((m) => (!onlyPending || !m.fee_paid_on) && (!needle || normalize(`${m.full_name ?? ''} ${m.email}`).includes(needle)));
  const width = useViewportWidth();
  const columns = columnsFor(width);
  const narrow = cardWidth(width, columns) < CHIP_FULL;

  return (
    <Screen maxWidth={ADMIN_WIDTH}>
      <View style={styles.top}>
        <AdminTabs />
        <Title>{t('admin.membersTitle')}</Title>
        {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
        {year !== undefined && nowYear !== undefined ? (
          <FeeYearPanel
            years={feeYears ?? []}
            year={year}
            currentYear={nowYear}
            onSelectYear={setPickedYear}
            onSaveAmount={(y, cents) =>
              run(async () => {
                await setFeeYear(y, cents);
                reloadYears();
              })
            }
          />
        ) : null}
        <Toggle label={t('membership.fees.onlyPending')} value={onlyPending} onChange={setOnlyPending} />
        <TextField
          label={t('admin.search')}
          placeholder={t('admin.searchPlaceholder')}
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {members ? <Body>{t('membership.fees.count', { paid: paidCount, total: members.length })}</Body> : null}
        {shown?.length === 0 ? <Notice>{t('membership.fees.noMembers')}</Notice> : null}
      </View>
      <View style={styles.grid}>
        {shown?.map((m) => (
          <View key={m.id} style={[styles.cell, { width: `${100 / columns}%` }]}>
            <MemberCard member={m} year={year} narrow={narrow} />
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
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -GAP / 2,
    rowGap: GAP,
  },
  cell: { paddingHorizontal: GAP / 2 },
});
