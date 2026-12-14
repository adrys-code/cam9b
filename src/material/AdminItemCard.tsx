import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { smallCardFooterStyle, smallCardStyle } from '@/ui/SmallCard';
import { Title } from '@/ui/Text';

import { gearPhotoUrl } from './api';
import type { GearItem } from './types';

type Props = {
  item: GearItem;
  /** Units at the Masia now (total minus picked-up units); undefined while reservations load. */
  home: number | undefined;
  /** Its edit panel is open (under the card's row). */
  open: boolean;
  onEdit: () => void;
  onShowReservations: () => void;
};

/**
 * One item in the admin inventory, in the catalogue's small-card language (`ItemCard`): photo or
 * initial on top, centred name and category, a bold "Stock" over a "1 de 3" chip, then one pill
 * "Editar" and a ghost "Veure reserves". Editing, who has it and archiving live in the panel the
 * page opens under the card's row.
 */
export function AdminItemCard({ item, home, open, onEdit, onShowReservations }: Props) {
  const { t } = useTranslation();
  const photo = gearPhotoUrl(item.photo_path);
  return (
    <View style={item.archived ? styles.archivedCard : smallCardStyle} testID={`admin-item-card-${item.id}`}>
      {photo ? (
        <Image
          source={{ uri: photo }}
          style={styles.photo}
          resizeMode="cover"
          accessibilityLabel={t('material.photo', { name: item.name })}
        />
      ) : (
        <View style={[styles.photo, styles.placeholder]}>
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
        {item.archived ? <Chip label={t('material.admin.archived')} kind="outline" /> : null}
        <View style={styles.stock}>
          <Text style={styles.stockTitle}>{t('material.stockLabel')}</Text>
          {home !== undefined ? (
            <Chip
              label={t('material.stockChip', { n: home, total: item.total_qty })}
              accessibilityLabel={t('material.availableNow', { n: home, total: item.total_qty })}
              kind={home > 0 ? 'success' : 'mustard'}
            />
          ) : (
            <Chip label={t('material.total', { n: item.total_qty })} />
          )}
        </View>
      </View>
      <View style={[smallCardFooterStyle, styles.footer]}>
        <Button
          pill
          label={t('material.admin.edit')}
          accessibilityLabel={t('material.admin.editLabel', { name: item.name })}
          variant={open ? 'primary' : 'outline'}
          onPress={onEdit}
        />
        <Button
          compact
          label={t('material.admin.byItem.link')}
          accessibilityLabel={t('material.admin.byItem.linkLabel', { name: item.name })}
          variant="ghost"
          onPress={onShowReservations}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  archivedCard: { ...smallCardStyle, opacity: 0.75 },
  photo: { width: '100%', aspectRatio: 4 / 3, backgroundColor: colors.placeholder },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: fonts.condensed, fontSize: 40, lineHeight: 44, color: colors.muted, opacity: 0.6 },
  body: { alignItems: 'center', paddingHorizontal: space.sm, paddingTop: space.md, gap: space.xs },
  name: { fontFamily: fonts.bodySemiBold, fontSize: 16, lineHeight: 21, color: colors.ink, textAlign: 'center', textTransform: 'none' },
  muted: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted, textAlign: 'center' },
  stock: { marginTop: space.xs, alignItems: 'center', gap: space.xs },
  stockTitle: { fontFamily: fonts.bodySemiBold, fontSize: 13, lineHeight: 18, color: colors.ink, textAlign: 'center' },
  footer: { gap: space.xs },
});
