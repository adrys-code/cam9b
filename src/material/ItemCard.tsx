import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { smallCardFooterStyle, smallCardStyle } from '@/ui/SmallCard';
import { Title } from '@/ui/Text';

import { gearPhotoUrl } from './api';
import { formatDay } from './dates';
import type { GearItem } from './types';

type Props = {
  item: GearItem;
  /** Free units today (current stock); undefined while it loads. */
  availableNow: number | undefined;
  /** Free units for the chosen dates; undefined while there are no valid dates (or still loading). */
  available: number | undefined;
  /** The chosen dates (YYYY-MM-DD), labelling `available`. */
  range: { from: string; to: string } | null;
  /** Why "Reservar" is disabled, if it is (read out as the button's hint). */
  blockedKey: string | null;
  /** The reserve form for this item is open (under its row). */
  open: boolean;
  onReserve: () => void;
};

/**
 * One item in the member catalogue, in the small-card language of `MemberCard`: photo on top
 * (rounded by the card), centred name, muted category and notes, a bold "Stock" line over today's
 * chip ("1 de 3"), a bold "Data seleccionada" line over the chip for the chosen dates ("—" until then), then a pill "Reservar" at the bottom. The reserve form is drawn by the page
 * under the card's row, since a ~165 px card has no room for it.
 */
export function ItemCard({ item, availableNow, available, range, blockedKey, open, onReserve }: Props) {
  const { t } = useTranslation();
  const photo = gearPhotoUrl(item.photo_path);
  return (
    <View style={smallCardStyle} testID={`item-card-${item.id}`}>
      {photo ? (
        <Image
          source={{ uri: photo }}
          style={styles.photo}
          resizeMode="cover"
          accessibilityLabel={t('material.photo', { name: item.name })}
        />
      ) : (
        <View style={[styles.photo, styles.placeholder]} testID={`item-photo-placeholder-${item.id}`}>
          <Text style={styles.initial} aria-hidden>
            {item.name.trim().charAt(0).toUpperCase()}
          </Text>
        </View>
      )}
      <View style={styles.body}>
        <Title aria-level={3} style={styles.name} numberOfLines={2}>
          {item.name}
        </Title>
        <Text style={styles.muted} numberOfLines={1}>
          {t(`material.categories.${item.category}`)}
        </Text>
        {item.notes ? (
          <Text style={styles.notes} numberOfLines={2}>
            {item.notes}
          </Text>
        ) : null}
        <View style={styles.chips}>
          <Text style={styles.stockTitle}>{t('material.stockLabel')}</Text>
          {availableNow !== undefined ? (
            <View style={styles.chipRow}>
              <Chip
                label={t('material.stockChip', { n: availableNow, total: item.total_qty })}
                accessibilityLabel={t('material.availableNow', { n: availableNow, total: item.total_qty })}
                kind={availableNow > 0 ? 'success' : 'mustard'}
              />
            </View>
          ) : (
            <View style={styles.chipRow}>
              <Chip label={t('material.total', { n: item.total_qty })} />
            </View>
          )}
          {/* Always there (a neutral "—" until dates are chosen), so picking dates never moves the cards. */}
          <Text style={styles.stockTitle}>{t('material.selectedLabel')}</Text>
          {available !== undefined && range ? (
            <View style={styles.chipRow}>
              <Chip
                label={t('material.stockChip', { n: available, total: item.total_qty })}
                accessibilityLabel={t('material.availableForDates', {
                  from: formatDay(range.from),
                  to: formatDay(range.to),
                  n: available,
                  total: item.total_qty,
                })}
                kind={available > 0 ? 'success' : 'mustard'}
              />
            </View>
          ) : (
            <View style={styles.chipRow}>
              <Chip label="—" accessibilityLabel={t('material.needDates')} />
            </View>
          )}
        </View>
      </View>
      <View style={smallCardFooterStyle}>
        <Button
          pill
          label={t('material.reserve')}
          variant={open ? 'primary' : 'outline'}
          onPress={onReserve}
          disabled={!!blockedKey}
          accessibilityHint={blockedKey ? t(blockedKey) : undefined}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 4 / 3, backgroundColor: colors.placeholder },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: fonts.condensed, fontSize: 40, lineHeight: 44, color: colors.muted, opacity: 0.6 },
  body: { alignItems: 'center', paddingHorizontal: space.sm, paddingTop: space.md, gap: space.xs },
  name: { fontFamily: fonts.bodySemiBold, fontSize: 16, lineHeight: 21, color: colors.ink, textAlign: 'center', textTransform: 'none' },
  muted: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted, textAlign: 'center' },
  notes: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.muted, textAlign: 'center' },
  chips: { marginTop: space.xs, alignItems: 'center', gap: space.xs },
  chipRow: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'center' },
  stockTitle: { fontFamily: fonts.bodySemiBold, fontSize: 13, lineHeight: 18, color: colors.ink, textAlign: 'center' },
});
