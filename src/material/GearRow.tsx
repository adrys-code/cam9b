import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';

import { AvailabilityChip, GearPhoto, GearStepper } from './GearParts';
import type { GearItem } from './types';

/** Fixed widths so every row's chip and controls line up. */
const CHIP_W = 110;
const CTL_W = 220;
const CTL_W_NARROW = 104;
/** Every row is this tall (one-line name), so pages keep one height. */
const ROW_H = 64;
const ROW_H_NARROW = 92;

type Props = {
  item: GearItem;
  picked: number;
  free: number | undefined;
  freeNow: number | undefined;
  range: { from: string; to: string } | null;
  blockedKey: string | null;
  /** Under «Tot»: the category first in the small line. */
  showCategory: boolean;
  /** Phones: the chip (or the stepper) goes under the name; only the button on the right. */
  narrow: boolean;
  onAdd: () => void;
  onRemove: () => void;
  onStep: (delta: number) => void;
};

/**
 * A dense catalogue row (/material, «Llista»): thumbnail, name over «Escalada · N al club · notes»,
 * the availability chip, then «Afegir»; once picked, a − N + stepper (when more than one unit is
 * free) and «Treure».
 */
export function GearRow({ item, picked, free, freeNow, range, blockedKey, showCategory, narrow, onAdd, onRemove, onStep }: Props) {
  const { t } = useTranslation();
  const max = free ?? 0;
  const sub = [showCategory ? t(`material.categories.${item.category}`) : '', t('material.atClub', { count: item.total_qty }), item.notes?.trim()]
    .filter(Boolean)
    .join(' · ');
  const stepper = picked > 0 && max > 1 ? <GearStepper name={item.name} value={picked} max={max} onStep={onStep} compact /> : null;
  const chip = <AvailabilityChip item={item} free={free} freeNow={freeNow} range={range} />;
  const button =
    picked > 0 ? (
      <Button compact pill variant="primary" label={t('material.remove')} accessibilityLabel={t('material.removeLabel', { name: item.name })} onPress={onRemove} />
    ) : (
      <Button
        compact
        pill
        variant="outline"
        label={t('material.add')}
        accessibilityLabel={t('material.addLabel', { name: item.name })}
        accessibilityHint={blockedKey ? t(blockedKey) : undefined}
        disabled={!!blockedKey}
        onPress={onAdd}
      />
    );
  return (
    <View style={[picked > 0 ? styles.rowOn : styles.row, { height: narrow ? ROW_H_NARROW : ROW_H }]} testID={`gear-row-${item.id}`}>
      <GearPhoto item={item} style={narrow ? styles.thumbSmall : styles.thumb} initialSize={18} />
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {sub}
        </Text>
        {narrow ? (stepper ?? chip) : null}
      </View>
      {narrow ? null : <View style={styles.chip}>{chip}</View>}
      <View style={[styles.ctl, { width: narrow ? CTL_W_NARROW : CTL_W }]}>
        {narrow ? null : stepper}
        {button}
      </View>
    </View>
  );
}

/** An empty row of the same height: pads a short last page. */
export function GearRowFiller({ narrow }: { narrow: boolean }) {
  return <View testID="gear-row-filler" style={{ height: narrow ? ROW_H_NARROW : ROW_H }} aria-hidden />;
}

const row = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: space.sm + 6,
  paddingHorizontal: 4,
  borderBottomWidth: 1,
  borderBottomColor: colors.hairline,
} as const;

const styles = StyleSheet.create({
  row,
  rowOn: { ...row, backgroundColor: colors.surface },
  thumb: { width: 48, height: 48, borderRadius: radius.control, overflow: 'hidden' },
  thumbSmall: { width: 40, height: 40, borderRadius: radius.control, overflow: 'hidden' },
  text: { flex: 1, minWidth: 0, gap: 2, alignItems: 'flex-start' },
  name: { fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 20, color: colors.ink },
  sub: { alignSelf: 'stretch', fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  chip: { width: CHIP_W },
  ctl: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space.sm },
});
