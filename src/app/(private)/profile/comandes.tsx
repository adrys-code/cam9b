import { Link, type Href } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useLoader } from '@/lib/useLoader';
import { getShopSettings, listMyOrders } from '@/shop/api';
import { OrderProgress, Price, StatusChip } from '@/shop/parts';
import { madridDay } from '@/shop/OrderSteps';
import { lineText, orderLabel, visibleOrders, type Order } from '@/shop/orders';
import { colors, fonts, radius, space } from '@/theme/tokens';
import { formatCents } from '@/treasury/money';
import { ButtonLink } from '@/ui/ButtonLink';
import { toLang } from '@/ui/dateFormat';
import { Headline } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { Screen } from '@/ui/Screen';
import { Body } from '@/ui/Text';

import type { ShopSettings } from '@/shop/api';

// One flat style object: it goes to a <Link asChild> child.
const card: ViewStyle = { borderWidth: 1, borderColor: colors.ink, borderRadius: radius.card, backgroundColor: colors.surface, paddingVertical: 18, paddingHorizontal: 20, gap: 10 };

function OrderCard({ order, settings }: { order: Order; settings: ShopSettings }) {
  const { t, i18n } = useTranslation();
  const lang = toLang(i18n.language);
  const note =
    order.status === 'picked_up' && order.pickedUpAt
      ? t('shop.myOrders.pickedOn', { date: madridDay(order.pickedUpAt, lang) })
      : order.status === 'ready'
        ? t('shop.myOrders.where', { place: settings.pickupPlace, hours: settings.pickupHours[lang].toLowerCase() })
        : order.paidAt
          ? t('shop.myOrders.paidOn', { date: madridDay(order.paidAt, lang) })
          : '';
  return (
    <Link href={`/botiga/comanda/${order.id}` as Href} asChild>
      <Pressable testID={`order-${order.number}`} accessibilityRole="link" style={order.status === 'picked_up' ? { ...card, opacity: 0.8 } : card}>
        <View style={styles.top}>
          <Text style={styles.ref}>{orderLabel(order)}</Text>
          <StatusChip status={order.status} />
        </View>
        <Body style={styles.sub}>{order.lines.map((l) => lineText(l)).join(' · ')}</Body>
        <OrderProgress status={order.status} />
        <View style={styles.foot}>
          <Body style={styles.note}>{note}</Body>
          <Price size={18}>{formatCents(order.totalCents)}</Price>
        </View>
      </Pressable>
    </Link>
  );
}

/** /profile/comandes: «Les meves comandes», each Botiga order with its progress. */
export default function MyOrdersScreen() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const userId = session?.user?.id ?? '';
  const load = useCallback(async () => {
    const [orders, settings] = await Promise.all([listMyOrders(userId), getShopSettings()]);
    return { orders: visibleOrders(orders), settings };
  }, [userId]);
  const { data } = useLoader(load);
  return (
    <Screen maxWidth={860}>
      <Headline line1={t('shop.myOrders.title')} line2={t('shop.myOrders.accent')} size="small" level={1} />
      {!data ? (
        <MonoLabel tone="muted">{t('common.loading')}</MonoLabel>
      ) : data.orders.length === 0 ? (
        <View style={{ gap: space.md, alignItems: 'flex-start' }}>
          <Body>{t('shop.myOrders.empty')}</Body>
          <ButtonLink href="/botiga" label={t('shop.cart.goShop')} variant="outline" />
        </View>
      ) : (
        <View style={{ gap: space.md }}>
          {data.orders.map((o) => (
            <OrderCard key={o.id} order={o} settings={data.settings} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  ref: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, color: colors.ink },
  sub: { color: colors.sub },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  note: { fontSize: 13, color: colors.sub, flexShrink: 1 },
});
