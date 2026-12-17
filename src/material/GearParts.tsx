import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, Text, View, type ImageStyle, type StyleProp } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, fonts, radius } from '@/theme/tokens';
import { Chip } from '@/ui/Chip';

import { gearPhotoUrl } from './api';
import { formatDay } from './dates';
import type { GearItem } from './types';

/** The item's photo, or its initial on the placeholder tone. */
export function GearPhoto({ item, style, initialSize = 28 }: { item: GearItem; style: StyleProp<ImageStyle>; initialSize?: number }) {
  const { t } = useTranslation();
  const photo = gearPhotoUrl(item.photo_path);
  if (photo) {
    return <Image source={{ uri: photo }} style={style} resizeMode="cover" accessibilityLabel={t('material.photo', { name: item.name })} />;
  }
  return (
    <View style={[style as object, styles.placeholder]} testID={`item-photo-placeholder-${item.id}`}>
      <Text style={[styles.initial, { fontSize: initialSize, lineHeight: initialSize * 1.1 }]} aria-hidden>
        {item.name.trim().charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

/**
 * The one availability chip of an item: with dates, «3 lliures» (green) or «Ocupat» (mustard);
 * before them, today's stock «1 de 3»; while that loads, nothing.
 */
export function AvailabilityChip({
  item,
  free,
  freeNow,
  range,
}: {
  item: GearItem;
  /** Free units for the chosen dates; undefined without dates (or while they load). */
  free: number | undefined;
  /** Free units today; undefined while it loads. */
  freeNow: number | undefined;
  range: { from: string; to: string } | null;
}) {
  const { t } = useTranslation();
  if (range && free !== undefined) {
    return (
      <Chip
        label={free > 0 ? t('material.free', { count: free }) : t('material.taken')}
        kind={free > 0 ? 'success' : 'mustard'}
        accessibilityLabel={t('material.availableForDates', { from: formatDay(range.from), to: formatDay(range.to), n: free, total: item.total_qty })}
      />
    );
  }
  if (freeNow === undefined) return null;
  return (
    <Chip
      label={t('material.stockChip', { n: freeNow, total: item.total_qty })}
      accessibilityLabel={t('material.availableNow', { n: freeNow, total: item.total_qty })}
    />
  );
}

/** − n + for one booking line; 44 px targets (36 in `compact` rows). «+» stops at `max`. */
export function GearStepper({
  name,
  value,
  max,
  onStep,
  compact = false,
  disabled = false,
}: {
  name: string;
  value: number;
  max: number;
  onStep: (delta: number) => void;
  compact?: boolean;
  /** Both buttons held (the Botiga, while a change is on its way). */
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const btn = compact ? styles.btnCompact : styles.btn;
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('material.less', { name })}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => onStep(-1)}
        style={btn}
        hitSlop={compact ? 4 : 0}
      >
        <Text style={disabled ? styles.signOff : styles.sign}>−</Text>
      </Pressable>
      <Text style={styles.value} accessibilityLiveRegion="polite">
        {value}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('material.more', { name })}
        accessibilityState={{ disabled: disabled || value >= max }}
        disabled={disabled || value >= max}
        onPress={() => onStep(1)}
        style={btn}
        hitSlop={compact ? 4 : 0}
      >
        <Text style={disabled || value >= max ? styles.signOff : styles.sign}>+</Text>
      </Pressable>
    </View>
  );
}

/** A bin that takes a whole line out of «La teva comanda» / «La teva reserva» in one tap. */
export function RemoveLineButton({ name, onPress, disabled = false }: { name: string; onPress: () => void; disabled?: boolean }) {
  const { t } = useTranslation();
  const color = disabled ? colors.hairline : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('common.removeItem', { name })}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={styles.bin}
    >
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <Path d="M4 7h16" />
        <Path d="M10 11v6M14 11v6" />
        <Path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
        <Path d="M9 7V4h6v3" />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bin: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control },
  placeholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.placeholder },
  initial: { fontFamily: fonts.condensed, color: colors.muted, opacity: 0.6 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.control, overflow: 'hidden' },
  btn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  btnCompact: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  sign: { fontFamily: fonts.body, fontSize: 20, lineHeight: 24, color: colors.ink },
  signOff: { fontFamily: fonts.body, fontSize: 20, lineHeight: 24, color: colors.hairline },
  value: { minWidth: 24, textAlign: 'center', fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.ink },
});
