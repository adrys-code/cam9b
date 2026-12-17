import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';

import { AvailabilityChip, GearPhoto, GearStepper } from './GearParts';
import type { GearItem } from './types';

/** Fixed widths so every row's chip and control line up. */
const CHIP_W = 110;
const CTL_W = 128;

type Props = {
  item: GearItem;
  picked: number;
  free: number | undefined;
  freeNow: number | undefined;
  range: { from: string; to: string } | null;
  blockedKey: string | null;
  /** Phones: no chip column (the control says enough). */
  narrow: boolean;
  onAdd: () => void;
  onStep: (delta: number) => void;
};

/**
 * A dense catalogue row (/material, «Llista»): thumbnail, name over «N al club» (and the notes),
 * the availability chip, then «+ Afegir», which becomes a − N + stepper once picked.
 */
export function GearRow({ item, picked, free, freeNow, range, blockedKey, narrow, onAdd, onStep }: Props) {
  const { t } = useTranslation();
  const sub = [t('material.atClub', { count: item.total_qty }), item.notes?.trim()].filter(Boolean).join(' · ');
  return (
    <View style={picked > 0 ? styles.rowOn : styles.row} testID={`gear-row-${item.id}`}>
      <GearPhoto item={item} style={narrow ? styles.thumbSmall : styles.thumb} initialSize={18} />
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={2}>
          {item.name}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {sub}
        </Text>
        {narrow ? <AvailabilityChip item={item} free={free} freeNow={freeNow} range={range} /> : null}
      </View>
      {narrow ? null : (
        <View style={styles.chip}>
          <AvailabilityChip item={item} free={free} freeNow={freeNow} range={range} />
        </View>
      )}
      <View style={styles.ctl}>
        {picked > 0 ? (
          <GearStepper name={item.name} value={picked} max={free ?? 0} onStep={onStep} compact />
        ) : (
          <Button
            compact
            pill
            variant="outline"
            label={blockedKey ? t('material.addShort') : t('material.add')}
            accessibilityLabel={t('material.addLabel', { name: item.name })}
            accessibilityHint={blockedKey ? t(blockedKey) : undefined}
            disabled={!!blockedKey}
            onPress={onAdd}
          />
        )}
      </View>
    </View>
  );
}

const row = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: space.sm + 6,
  paddingVertical: 7,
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
  sub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  chip: { width: CHIP_W },
  ctl: { width: CTL_W, alignItems: 'flex-end' },
});
