import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { Body } from '@/ui/Text';

/** «Només recollida a La Masia»: the catalogue's pickup panel (made to order, no shipping). */
export function PickupNote() {
  const { t } = useTranslation();
  return (
    <View testID="shop-pickup" style={styles.box}>
      <Text style={styles.title}>{t('shop.pickup.title')}</Text>
      <Body style={styles.text}>{t('shop.pickup.text')}</Body>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space.md,
    rowGap: space.sm,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.panel,
    paddingVertical: 18,
    paddingHorizontal: 22,
    backgroundColor: colors.surface,
  },
  title: { fontFamily: fonts.condensed, fontSize: 20, lineHeight: 24, textTransform: 'uppercase', color: colors.ink },
  text: { color: colors.sub, flexShrink: 1, flexBasis: 320, flexGrow: 1 },
});
