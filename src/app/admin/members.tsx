import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, StyleSheet, View } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { useAuth } from '@/auth/AuthProvider';
import { useNowYear } from '@/events/useNowYear';
import { MembershipError, removeMember, setAdmin } from '@/membership/api';
import { FeeStatus } from '@/membership/FeeStatus';
import { FeeYearPanel } from '@/membership/FeeYearPanel';
import { listFeeYears, listMembersWithFees, setFee, setFeeYear, type MemberWithFee } from '@/membership/fees';
import { useLoader } from '@/lib/useLoader';
import { colors, fonts, radius } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';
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
  const shown = onlyPending ? members?.filter((m) => !m.fee_paid_on) : members;

  return (
    <Screen maxWidth={720}>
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
      {members ? <Body>{t('membership.fees.count', { paid: paidCount, total: members.length })}</Body> : null}
      {shown?.length === 0 ? <Notice>{t('membership.fees.noMembers')}</Notice> : null}
      {shown?.map((m) => (
        <View key={m.id} style={styles.card}>
          <View style={styles.who}>
            <Avatar path={m.avatar_path} name={m.full_name} email={m.email} size={48} testID={`member-avatar-photo-${m.id}`} />
            <View style={styles.whoText}>
              <Body style={{ fontFamily: fonts.bodySemiBold }}>
                {m.full_name || '—'} {m.role === 'admin' ? '· admin' : ''}
              </Body>
              <Body style={{ color: colors.sub }}>{`${m.email} · ${m.phone ?? '—'}`}</Body>
            </View>
          </View>
          <Body style={{ color: colors.sub }}>
            {t(m.is_federated ? 'admin.federated' : 'admin.notFederated')}
            {m.licence_expires_on ? ` (${m.licence_expires_on})` : ''}
          </Body>
          {year !== undefined ? (
            <FeeStatus
              year={year}
              paidOn={m.fee_paid_on}
              note={m.fee_note}
              onMark={(v) => run(() => setFee(m.id, year, true, v))}
              onUnmark={() => run(() => setFee(m.id, year, false))}
            />
          ) : null}
          <View style={styles.actions}>
            <Button
              label={t(m.role === 'admin' ? 'admin.removeAdmin' : 'admin.makeAdmin')}
              variant="outline"
              onPress={() => run(() => setAdmin(m.id, m.role !== 'admin'))}
            />
            {m.id !== profile?.id ? (
              <Button
                label={t('admin.remove')}
                variant="danger"
                onPress={async () => {
                  if (await confirm(t('admin.confirmRemove', { name: m.full_name }))) run(() => removeMember(m.id));
                }}
              />
            ) : null}
          </View>
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  whoText: { flex: 1, gap: 2 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: 16, gap: 6 },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 8 },
});
