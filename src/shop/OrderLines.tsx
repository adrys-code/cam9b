import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { formatCents } from '@/treasury/money';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body } from '@/ui/Text';

import { variantLabel } from '../../supabase/functions/_shared/shopCatalogue';
import type { Order } from './orders';
import { Price, ProductPhoto } from './parts';

/**
 * «Què has comprat» on an order's page: each line as in the cart (photo, name, variant or «Mida
 * única», «N × preu», line total), the handling fee («Despeses de gestió») when it had one, and the
 * order's total, at the prices it was paid at.
 */
export function OrderLines({ order }: { order: Order }) {
  const { t } = useTranslation();
  return (
    <View testID="order-lines" style={styles.box}>
      <MonoLabel>{t('shop.order.items')}</MonoLabel>
      {order.lines.map((l, i) => {
        const variant = variantLabel({ model: l.model, colorName: l.colorName, size: l.size });
        return (
          <View key={`${l.productId ?? ''}|${l.model}|${l.color}|${l.size}|${i}`} style={styles.line}>
            <ProductPhoto path={l.photo} style={styles.thumb} />
            <View style={styles.body}>
              <Text style={styles.name}>{l.productName}</Text>
              <Body style={styles.sub}>{variant || t('shop.cart.oneSize')}</Body>
            </View>
            <View style={styles.end}>
              <Price size={18}>{formatCents(l.unitPriceCents * l.quantity)}</Price>
              <Text style={styles.sub}>{t('shop.panel.line', { qty: l.quantity, price: formatCents(l.unitPriceCents) })}</Text>
            </View>
          </View>
        );
      })}
      {(order.handlingCents ?? 0) > 0 ? (
        <View testID="order-handling" style={styles.handlingRow}>
          <Body>{t('shop.cart.handling')}</Body>
          <Body>{formatCents(order.handlingCents ?? 0)}</Body>
        </View>
      ) : null}
      <View style={styles.totalRow}>
        <Text style={styles.total}>{t('shop.cart.total')}</Text>
        <Price size={22}>{formatCents(order.totalCents)}</Price>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.xs, borderTopWidth: 1, borderTopColor: colors.ink, paddingTop: space.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  thumb: { width: 64, height: 64, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline },
  body: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.condensed, fontSize: 16, lineHeight: 19, textTransform: 'uppercase', color: colors.ink },
  end: { alignItems: 'flex-end', gap: 2 },
  sub: { color: colors.sub, fontSize: 14 },
  handlingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: space.sm },
  total: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, textTransform: 'uppercase', color: colors.ink },
});
