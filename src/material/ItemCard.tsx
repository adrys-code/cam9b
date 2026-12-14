import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Body, Notice, Title } from '@/ui/Text';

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
  /** Why "Reservar" is disabled, if it is. */
  blockedKey: string | null;
  open: boolean;
  onReserve: () => void;
  /** The reserve form, shown under the item while open. */
  children?: ReactNode;
};

export function ItemCard({ item, availableNow, available, range, blockedKey, open, onReserve, children }: Props) {
  const { t } = useTranslation();
  const photo = gearPhotoUrl(item.photo_path);
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        {photo ? (
          <Image source={{ uri: photo }} style={styles.photo} accessibilityLabel={t('material.photo', { name: item.name })} />
        ) : null}
        <View style={styles.info}>
          <Title aria-level={3} style={styles.name}>
            {item.name}
          </Title>
          <Notice>{t(`material.categories.${item.category}`)}</Notice>
          {item.notes ? <Body>{item.notes}</Body> : null}
          {availableNow !== undefined ? (
            <Body style={styles.stock}>{t('material.availableNow', { n: availableNow, total: item.total_qty })}</Body>
          ) : (
            <Body>{t('material.total', { n: item.total_qty })}</Body>
          )}
          {available !== undefined && range ? (
            <Notice tone={available > 0 ? 'success' : 'error'}>
              {t('material.availableForDates', {
                from: formatDay(range.from),
                to: formatDay(range.to),
                n: available,
                total: item.total_qty,
              })}
            </Notice>
          ) : null}
        </View>
      </View>
      {open ? (
        children
      ) : (
        <View style={styles.actions}>
          <Button label={t('material.reserve')} variant="outline" onPress={onReserve} disabled={!!blockedKey} />
          {blockedKey ? <Notice>{t(blockedKey)}</Notice> : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.md,
  },
  row: { flexDirection: 'row', gap: space.md, flexWrap: 'wrap' },
  photo: { width: 96, height: 96, borderRadius: radius.sm, backgroundColor: colors.tint },
  info: { flex: 1, minWidth: 180, gap: space.xs },
  name: { fontSize: 20 },
  stock: { fontFamily: fonts.bodySemiBold },
  actions: { gap: space.sm, alignItems: 'flex-start' },
});
