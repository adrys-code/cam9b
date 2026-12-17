import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space, tracking } from '@/theme/tokens';
import { Button } from '@/ui/Button';

import { AvailabilityChip, GearPhoto, GearStepper } from './GearParts';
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
  /** Under «Tot»: the item's category as a small label over its name. */
  showCategory: boolean;
  onAdd: () => void;
  onRemove: () => void;
  onStep: (delta: number) => void;
};

/**
 * A compact catalogue card (/material, «Targetes»): photo 4:3, name, one availability chip and an
 * explicit button: «Afegir», then «Treure» once it is in the booking (with a − N + stepper in the
 * chip's place when more than one unit is free). The card itself does nothing when tapped.
 * Every part has a fixed height, so all cards (and the page) keep one size.
 */
export function GearTile({ item, picked, free, freeNow, range, blockedKey, showCategory, onAdd, onRemove, onStep }: Props) {
  const { t } = useTranslation();
  const max = free ?? 0;
  return (
    <View testID={`gear-tile-${item.id}`} style={picked > 0 ? styles.cardOn : styles.card}>
      <GearPhoto item={item} style={styles.photo} />
      {picked > 0 ? (
        <Text style={styles.count} testID={`gear-count-${item.id}`} aria-hidden>
          {picked}
        </Text>
      ) : null}
      <View style={styles.body}>
        {showCategory ? (
          <Text style={styles.category} numberOfLines={1}>
            {t(`material.categories.${item.category}`)}
          </Text>
        ) : null}
        <Text style={styles.name} numberOfLines={2}>
          {item.name}
        </Text>
        <View style={styles.status}>
          {picked > 0 && max > 1 ? (
            <GearStepper name={item.name} value={picked} max={max} onStep={onStep} compact />
          ) : (
            <AvailabilityChip item={item} free={free} freeNow={freeNow} range={range} />
          )}
        </View>
      </View>
      <View style={styles.foot}>
        {picked > 0 ? (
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
        )}
      </View>
    </View>
  );
}

/** An empty, invisible card: pads a short last page to full rows, so the page keeps its height. */
export function GearTileFiller({ showCategory }: { showCategory: boolean }) {
  return (
    <View testID="gear-tile-filler" style={styles.filler} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={styles.photo} />
      <View style={styles.body}>
        {showCategory ? <Text style={styles.category}> </Text> : null}
        <Text style={styles.name} numberOfLines={2}>
          {' '}
        </Text>
        <View style={styles.status} />
      </View>
      <View style={styles.foot}>
        <View style={styles.buttonSpace} />
      </View>
    </View>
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

const styles = StyleSheet.create({
  card,
  cardOn: { ...card, borderColor: colors.ink, outlineColor: colors.mustard, outlineWidth: 2, outlineStyle: 'solid' },
  filler: { ...card, opacity: 0, borderColor: 'transparent', backgroundColor: 'transparent' },
  photo: { width: '100%', aspectRatio: 4 / 3 },
  body: { paddingHorizontal: space.sm, paddingTop: space.sm, gap: 4 },
  category: {
    fontFamily: fonts.mono,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: tracking(10, 0.1),
    textTransform: 'uppercase',
    color: colors.muted,
  },
  // Always two lines tall, so one- and two-line names keep the cards level.
  name: { minHeight: 36, fontFamily: fonts.bodySemiBold, fontSize: 14, lineHeight: 18, color: colors.ink },
  status: { minHeight: 38, justifyContent: 'center', alignItems: 'flex-start' },
  foot: { padding: space.sm, paddingTop: 4, marginTop: 'auto' },
  /** A compact button's height (`buttonStyles.compact`). */
  buttonSpace: { height: 40 },
  count: {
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
    backgroundColor: colors.ink,
    color: colors.paper,
  },
});
