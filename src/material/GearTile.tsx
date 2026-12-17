import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';

import { AvailabilityChip, GearPhoto } from './GearParts';
import type { GearItem } from './types';

type Props = {
  item: GearItem;
  /** Units of it in «La teva reserva». */
  picked: number;
  free: number | undefined;
  freeNow: number | undefined;
  range: { from: string; to: string } | null;
  /** Why it cannot be added (read out as the hint), or null. */
  blockedKey: string | null;
  onAdd: () => void;
};

/**
 * A compact catalogue card (/material, «Targetes»): photo 4:3, name and one availability chip.
 * Tapping it adds one unit; the count shows in a badge and the card gets an ink border with a
 * mustard ring. A free card not picked yet shows a «+» badge; an occupied one is disabled.
 */
export function GearTile({ item, picked, free, freeNow, range, blockedKey, onAdd }: Props) {
  const { t } = useTranslation();
  const blocked = !!blockedKey;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('material.addLabel', { name: item.name })}
      accessibilityHint={blockedKey ? t(blockedKey) : picked > 0 ? t('material.inBooking', { count: picked }) : undefined}
      accessibilityState={{ disabled: blocked, selected: picked > 0 }}
      disabled={blocked}
      onPress={onAdd}
      testID={`gear-tile-${item.id}`}
      style={picked > 0 ? styles.cardOn : blocked ? styles.cardOff : styles.card}
    >
      <GearPhoto item={item} style={styles.photo} />
      {picked > 0 ? (
        <Text style={styles.count}>{picked}</Text>
      ) : !blocked ? (
        <Text style={styles.plus} aria-hidden>
          +
        </Text>
      ) : null}
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={2}>
          {item.name}
        </Text>
        <AvailabilityChip item={item} free={free} freeNow={freeNow} range={range} />
      </View>
    </Pressable>
  );
}

const card = {
  flex: 1,
  backgroundColor: colors.surface,
  borderColor: colors.hairline,
  borderWidth: 1.5,
  borderRadius: radius.card,
  overflow: 'hidden',
} as const;

const badge = {
  position: 'absolute',
  top: space.sm,
  right: space.sm,
  minWidth: 30,
  height: 30,
  paddingHorizontal: 6,
  borderRadius: radius.pill,
  overflow: 'hidden',
  textAlign: 'center',
  fontFamily: fonts.bodySemiBold,
  fontSize: 15,
  lineHeight: 27,
} as const;

const styles = StyleSheet.create({
  card,
  cardOn: { ...card, borderColor: colors.ink, outlineColor: colors.mustard, outlineWidth: 2, outlineStyle: 'solid' },
  cardOff: { ...card, opacity: 0.55 },
  photo: { width: '100%', aspectRatio: 4 / 3 },
  body: { padding: space.sm, gap: 6, flexGrow: 1 },
  name: { fontFamily: fonts.bodySemiBold, fontSize: 14, lineHeight: 18, color: colors.ink },
  count: { ...badge, backgroundColor: colors.ink, color: colors.paper },
  plus: { ...badge, backgroundColor: colors.paper, color: colors.ink, borderWidth: 1.5, borderColor: colors.ink, lineHeight: 25, fontSize: 18 },
});
