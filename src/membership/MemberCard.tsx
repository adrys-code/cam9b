import { Link, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { ButtonLink } from '@/ui/ButtonLink';
import { Chip } from '@/ui/Chip';

import { FeeForm } from './FeeForm';
import { madridDate, type MemberWithFee } from './fees';

const AVATAR = 88;

/**
 * One member in the admin grid, as a profile card: a band (mustard for admins, ink for members),
 * the round photo overlapping it, name and role, contact and licence, the year's fee as a chip,
 * and the actions at the bottom. The name and "Veure / editar" open the member's page.
 */
export function MemberCard({
  member: m,
  year,
  canRemove,
  onMarkFee,
  onUnmarkFee,
  onToggleAdmin,
  onRemove,
}: {
  member: MemberWithFee;
  /** Undefined until the current year is known: hides the fee. */
  year: number | undefined;
  canRemove: boolean;
  onMarkFee: (v: { paidOn: string; note: string }) => void;
  onUnmarkFee: () => void;
  onToggleAdmin: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  // The default date is taken when the form opens (an event), never during render.
  const [formDate, setFormDate] = useState<string | null>(null);
  const isAdmin = m.role === 'admin';
  const href = `/admin/members/${m.id}` as Href;
  const paid = !!m.fee_paid_on;
  const licence = t(m.is_federated ? 'admin.federated' : 'admin.notFederated');

  return (
    <View style={styles.card}>
      <View style={[styles.band, { backgroundColor: isAdmin ? colors.mustard : colors.ink }]} />
      <View style={styles.body}>
        <View style={styles.avatar}>
          <Avatar path={m.avatar_path} name={m.full_name} email={m.email} size={AVATAR} ring={colors.surface} testID={`member-avatar-photo-${m.id}`} />
        </View>
        <Link href={href} style={styles.name} numberOfLines={2}>
          {m.full_name || '—'}
        </Link>
        <Chip testID={`role-badge-${m.id}`} label={t(isAdmin ? 'admin.roleAdmin' : 'admin.roleMember')} kind={isAdmin ? 'ink' : 'outline'} />
        <View style={styles.meta}>
          <Text style={styles.metaText} numberOfLines={1}>
            {m.email}
          </Text>
          {m.phone ? <Text style={styles.metaText}>{m.phone}</Text> : null}
          <Text style={styles.metaText}>
            {m.is_federated && m.licence_expires_on ? `${licence} · ${t('admin.licenceUntil', { date: m.licence_expires_on })}` : licence}
          </Text>
        </View>
        {year !== undefined ? (
          <View style={styles.fee}>
            <Chip
              testID={`fee-chip-${m.id}`}
              label={`${t('membership.fees.title', { year })}: ${t(paid ? 'membership.fees.paid' : 'membership.fees.pending')}`}
              kind={paid ? 'success' : 'mustard'}
            />
            {m.fee_paid_on ? (
              <Text style={styles.metaText}>{[t('membership.fees.paidOnDate', { date: m.fee_paid_on }), m.fee_note].filter(Boolean).join(' · ')}</Text>
            ) : null}
            {formDate !== null ? (
              <FeeForm
                initialDate={formDate}
                onCancel={() => setFormDate(null)}
                onSubmit={(v) => {
                  setFormDate(null);
                  onMarkFee(v);
                }}
              />
            ) : null}
          </View>
        ) : null}
      </View>
      <View style={styles.footer}>
        <View style={styles.rule} />
        <View style={styles.actions}>
          {year !== undefined && formDate === null ? (
            paid ? (
              <Button compact label={t('membership.fees.unmark')} variant="outline" onPress={onUnmarkFee} />
            ) : (
              <Button compact label={t('membership.fees.markPaid')} variant="accent" onPress={() => setFormDate(madridDate(Date.now()))} />
            )
          ) : null}
          <ButtonLink compact href={href} label={t('admin.viewEdit')} variant="primary" />
          <Button compact label={t(isAdmin ? 'admin.removeAdmin' : 'admin.makeAdmin')} variant="outline" onPress={onToggleAdmin} />
          {canRemove ? <Button compact label={t('admin.remove')} variant="danger" onPress={onRemove} /> : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderColor: colors.ink,
    borderWidth: 1,
    overflow: 'hidden',
  },
  band: { height: 64 },
  body: { paddingHorizontal: space.md, gap: space.sm },
  avatar: { marginTop: -AVATAR / 2 },
  name: {
    fontFamily: fonts.condensed,
    fontSize: 24,
    lineHeight: 26,
    textTransform: 'uppercase',
    color: colors.ink,
  },
  meta: { gap: 2 },
  metaText: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  fee: { gap: space.xs, marginTop: space.xs },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    padding: space.md,
  },
  // Pushed to the bottom so the actions line up across a row of cards.
  footer: { marginTop: 'auto', paddingTop: space.md },
  rule: {
    height: 1,
    backgroundColor: colors.hairline,
    marginHorizontal: space.md,
  },
});
