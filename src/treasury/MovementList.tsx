import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { utcToMadridParts } from '@/events/dates';
import { colors, fonts, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body } from '@/ui/Text';

import { entryConcept, formatDay } from './labels';
import { entryShownDate, type Entry, type Movement } from './ledger';
import { formatCents, signedCents } from './money';

type Props = {
  entries: Entry[];
  /** The movement whose edit form is open (rendered in its place by `renderEditor`). */
  editingId: string | null;
  renderEditor: (m: Movement) => React.ReactNode;
  onEdit: (m: Movement) => void;
  onDelete: (m: Movement) => void;
  onOpenReceipt: (m: Movement) => void;
  busyId: string | null;
};

/**
 * The year's movements, newest first, between hairline rules: date and category, concept, signed
 * amount, then the event, notes, receipt and who changed it last. Fee lines are automatic (they
 * come from the fee records) and have no actions.
 */
export function MovementList({ entries, editingId, renderEditor, onEdit, onDelete, onOpenReceipt, busyId }: Props) {
  const { t } = useTranslation();
  if (entries.length === 0) return <Body>{t('treasury.empty')}</Body>;
  return (
    <View>
      {[...entries].reverse().map((e) => {
        if (e.source === 'manual' && e.movement.id === editingId) return <View key={e.key}>{renderEditor(e.movement)}</View>;
        const concept = entryConcept(e, t);
        return (
          <View key={e.key} style={styles.row} testID={`entry-${e.key}`}>
            <View style={styles.top}>
              <MonoLabel tone="muted" size={11} style={styles.meta}>
                {`${formatDay(entryShownDate(e))} · ${t(`treasury.categories.${e.category}`)}`}
              </MonoLabel>
              <Text style={styles.amount}>{formatCents(signedCents(e), { sign: true })}</Text>
            </View>
            {e.source === 'fees' ? (
              // A member's fee: who paid it, with their photo; it comes from Quotes and is not edited here.
              <View style={styles.payer}>
                <Avatar path={e.fee.member.avatarPath} name={e.fee.member.name} size={32} />
                <Text style={[styles.concept, styles.payerName]}>{concept}</Text>
              </View>
            ) : e.source === 'shop' ? (
              // A Botiga sale: who bought it, with their photo; it comes from the paid orders.
              <View style={styles.payer}>
                <Avatar path={e.sale.buyerAvatarPath ?? null} name={e.sale.buyerName} size={32} testID="shop-buyer-avatar" />
                <Text style={[styles.concept, styles.payerName]}>{concept}</Text>
              </View>
            ) : (
              <Text style={styles.concept}>{concept}</Text>
            )}
            {e.source === 'fees' && e.fee.viaStripe ? (
              <MonoLabel tone="muted" size={10}>
                {t('treasury.fees.viaStripe')}
              </MonoLabel>
            ) : null}
            {e.source === 'fees' && e.fee.licence ? (
              // Pass-through: collected with the fee for the federation, paid on to it by the club.
              <Text style={styles.sub}>
                {t('treasury.fees.licencePassThrough', {
                  licence: `${e.fee.licence.federation.toUpperCase()} ${e.fee.licence.code}`,
                  amount: formatCents(e.fee.licence.cents),
                })}
              </Text>
            ) : null}
            {e.source !== 'manual' ? null : (
              <>
                {e.movement.eventTitle ? <Text style={styles.sub}>{t('treasury.movements.event', { title: e.movement.eventTitle })}</Text> : null}
                {e.movement.notes ? <Text style={styles.sub}>{e.movement.notes}</Text> : null}
                <MonoLabel tone="muted" size={10}>
                  {e.movement.updatedBy
                    ? t('treasury.movements.lastChange', { name: e.movement.updatedBy, date: formatDay(utcToMadridParts(e.movement.updatedAt).date) })
                    : t('treasury.movements.lastChangeNoName', { date: formatDay(utcToMadridParts(e.movement.updatedAt).date) })}
                </MonoLabel>
                <View style={styles.actions}>
                  {e.movement.receiptPath ? (
                    <Button label={t('treasury.movements.receipt')} variant="ghost" compact onPress={() => onOpenReceipt(e.movement)} />
                  ) : null}
                  <Button
                    label={t('treasury.movements.edit')}
                    accessibilityLabel={t('treasury.movements.editLabel', { concept })}
                    variant="outline"
                    compact
                    onPress={() => onEdit(e.movement)}
                    disabled={busyId !== null}
                  />
                  <Button
                    label={t('treasury.movements.delete')}
                    accessibilityLabel={t('treasury.movements.deleteLabel', { concept })}
                    variant="danger"
                    compact
                    onPress={() => onDelete(e.movement)}
                    loading={busyId === e.movement.id}
                    disabled={busyId !== null}
                  />
                </View>
              </>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  payer: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  payerName: { flex: 1, minWidth: 0 },
  row: { paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: colors.hairline, gap: 4 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.sm, flexWrap: 'wrap' },
  meta: { flexShrink: 1 },
  amount: { fontFamily: fonts.condensed, fontSize: 22, color: colors.ink },
  concept: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.ink },
  sub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs },
});
