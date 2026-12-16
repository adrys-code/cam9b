import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FeeYearPanel } from '@/membership/FeeYearPanel';
import type { FeeYear, MemberWithFee } from '@/membership/fees';
import { colors, fonts, space } from '@/theme/tokens';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { Toggle } from '@/ui/Toggle';

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** 2026-01-10 → 10/01/2026. */
const dmy = (iso: string) => iso.split('-').reverse().join('/');

type Props = {
  year: number;
  /** Everyone from admin_member_list; plain users (no fee) are left out here. */
  members: MemberWithFee[] | undefined;
  feeYears: FeeYear[];
  /** Ticks (paid) or unticks one member's fee for the year. */
  onToggle: (member: MemberWithFee, paid: boolean) => Promise<void>;
  onSaveAmount: (year: number, amountCents: number) => Promise<boolean>;
};

/**
 * Tresoreria → Quotes: the year's amount, then every soci and admin with a tick for the fee, so the
 * treasurer marks who paid without opening each profile. Ticking dates the payment today.
 */
export function FeesChecklist({ year, members, feeYears, onToggle, onSaveAmount }: Props) {
  const { t } = useTranslation();
  const [onlyPending, setOnlyPending] = useState(false);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const payers = (members ?? []).filter((m) => m.role !== 'user');
  const paid = payers.filter((m) => m.fee_paid_on).length;
  const needle = fold(search.trim());
  const shown = payers.filter((m) => (!onlyPending || !m.fee_paid_on) && (!needle || fold(`${m.full_name ?? ''} ${m.email}`).includes(needle)));

  const toggle = async (m: MemberWithFee) => {
    setBusyId(m.id);
    setFailed(false);
    try {
      await onToggle(m, !m.fee_paid_on);
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={styles.wrap}>
      <FeeYearPanel years={feeYears} year={year} currentYear={year} onSaveAmount={onSaveAmount} />
      {members === undefined ? (
        <Body>{t('common.loading')}</Body>
      ) : (
        <>
          <MonoLabel>{t('membership.fees.count', { paid, total: payers.length })}</MonoLabel>
          <Toggle label={t('membership.fees.onlyPending')} value={onlyPending} onChange={setOnlyPending} />
          <TextField label={t('admin.search')} placeholder={t('admin.searchPlaceholder')} value={search} onChangeText={setSearch} />
          {failed ? <Notice tone="error">{t('common.error')}</Notice> : null}
          {shown.length === 0 ? <Body>{t('membership.fees.noMembers')}</Body> : null}
          <View style={styles.list}>
            {shown.map((m) => {
              const name = m.full_name || m.email;
              const on = !!m.fee_paid_on;
              return (
                <Pressable
                  key={m.id}
                  accessibilityRole="checkbox"
                  accessibilityLabel={name}
                  accessibilityState={{ checked: on, busy: busyId === m.id }}
                  disabled={busyId !== null}
                  onPress={() => toggle(m)}
                  style={styles.row}
                >
                  <View style={on ? [styles.box, styles.boxOn] : styles.box}>{on ? <Text style={styles.tick}>✓</Text> : null}</View>
                  <View style={styles.text}>
                    <Text style={styles.name}>{name}</Text>
                    <Text style={on ? styles.paid : styles.pending}>
                      {m.fee_paid_on ? t('membership.fees.paidOnDate', { date: dmy(m.fee_paid_on) }) : t('membership.fees.pending')}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  list: { borderTopWidth: 1, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  box: { width: 24, height: 24, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.ink },
  tick: { color: colors.paper, fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 18 },
  text: { flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.ink },
  paid: { fontFamily: fonts.body, fontSize: 14, color: colors.sub },
  pending: { fontFamily: fonts.body, fontSize: 14, color: colors.danger },
});
