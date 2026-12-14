import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, StyleSheet, View } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { useAuth } from '@/auth/AuthProvider';
import { useNowYear } from '@/events/useNowYear';
import { MembershipError, removeMember, setAdmin } from '@/membership/api';
import { FeeYearPanel } from '@/membership/FeeYearPanel';
import { listFeeYears, listMembersWithFees, setFee, setFeeYear, type MemberWithFee } from '@/membership/fees';
import { useLoader } from '@/lib/useLoader';
import { MemberCard } from '@/membership/MemberCard';
import { useViewportWidth } from '@/public/useWide';
import { layout, space } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { Toggle } from '@/ui/Toggle';

function confirm(message: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(message));
  return new Promise((resolve) =>
    Alert.alert('', message, [
      { text: 'No', style: 'cancel', onPress: () => resolve(false) },
      { text: 'OK', style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}

export default function MembersScreen() {
  const { t } = useTranslation();
  const { profile, refreshProfile } = useAuth();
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
  const columns = columnsFor(useViewportWidth());

  return (
    <Screen maxWidth={layout.maxWidth}>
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
            <MemberCard
              member={m}
              year={year}
              canRemove={m.id !== profile?.id}
              onMarkFee={(v) => year !== undefined && run(() => setFee(m.id, year, true, v))}
              onUnmarkFee={() => year !== undefined && run(() => setFee(m.id, year, false))}
              onToggleAdmin={() => run(() => setAdmin(m.id, m.role !== 'admin'))}
              onRemove={async () => {
                if (await confirm(t('admin.confirmRemove', { name: m.full_name }))) run(() => removeMember(m.id));
              }}
            />
          </View>
        ))}
      </View>
    </Screen>
  );
}

const GAP = space.md;

/** 1 column on phones, 2 on tablets, 3–4 on desktop. 0 (before hydration) = phone. */
function columnsFor(width: number): number {
  if (width >= 1360) return 4;
  if (width >= 1024) return 3;
  if (width >= 640) return 2;
  return 1;
}

/** Name or email contains the query, ignoring case and accents. */
function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const styles = StyleSheet.create({
  top: { width: '100%', maxWidth: 720, gap: space.lg },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -GAP / 2,
    rowGap: GAP,
  },
  cell: { paddingHorizontal: GAP / 2 },
});
