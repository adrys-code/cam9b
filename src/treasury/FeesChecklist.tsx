import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FeeYearPanel } from '@/membership/FeeYearPanel';
import type { FeeYear, MemberWithFee } from '@/membership/fees';
import { useViewportWidth } from '@/public/useWide';
import { colors, fonts, radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { smallCardStyle } from '@/ui/SmallCard';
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
 * Tresoreria → Quotes: the year's amount, then a card per soci and admin (photo, name, paid or
 * pending); tapping the card ticks or unticks the fee, so the treasurer marks who paid without
 * opening each profile. Ticking dates the payment today.
 */
export function FeesChecklist({ year, members, feeYears, onToggle, onSaveAmount }: Props) {
  const { t } = useTranslation();
  const [onlyPending, setOnlyPending] = useState(false);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const width = useViewportWidth();
  // Two cards a row on phones, three or four in the 720 px column.
  const columns = width >= 640 ? 4 : width >= 480 ? 3 : 2;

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
          <View style={styles.grid}>
            {shown.map((m) => {
              const name = m.full_name || m.email;
              const on = !!m.fee_paid_on;
              return (
                <View key={m.id} style={[styles.cell, { width: `${100 / columns}%` }]}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel={name}
                    accessibilityState={{ checked: on, busy: busyId === m.id }}
                    disabled={busyId !== null}
                    onPress={() => toggle(m)}
                    style={on ? cardOn : cardOff}
                  >
                    <View style={on ? [styles.box, styles.boxOn] : styles.box}>{on ? <Text style={styles.tick}>✓</Text> : null}</View>
                    <Avatar path={m.avatar_path} name={m.full_name} email={m.email} size={64} />
                    <Text style={styles.name} numberOfLines={2}>
                      {name}
                    </Text>
                    <Text style={on ? styles.paid : styles.pending}>
                      {m.fee_paid_on
                        ? t(m.fee_via_stripe ? 'membership.fees.paidOnlineOnDate' : 'membership.fees.paidOnDate', { date: dmy(m.fee_paid_on) })
                        : t('membership.fees.pendingCard')}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </>
      )}
    </View>
  );
}

const card = { ...smallCardStyle, alignItems: 'center', gap: space.xs, paddingHorizontal: space.sm, paddingTop: space.lg, paddingBottom: space.md } as const;
/** Paid: a green edge; pending: mustard, so the unpaid ones stand out. */
const cardOn = { ...card, borderColor: colors.success, borderWidth: 2 };
const cardOff = { ...card, borderColor: colors.mustard, borderWidth: 2 };

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space.xs, rowGap: space.sm },
  cell: { paddingHorizontal: space.xs },
  box: { position: 'absolute', top: space.sm, right: space.sm, width: 24, height: 24, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  boxOn: { backgroundColor: colors.success, borderColor: colors.success },
  tick: { color: colors.paper, fontFamily: fonts.bodySemiBold, fontSize: 14, lineHeight: 17 },
  name: { fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 20, color: colors.ink, textAlign: 'center', marginTop: space.xs },
  paid: { fontFamily: fonts.body, fontSize: 13, color: colors.sub, textAlign: 'center' },
  pending: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.danger, textAlign: 'center' },
});
