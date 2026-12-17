import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useRequireRole } from '@/auth/useRequireRole';
import { useLoader } from '@/lib/useLoader';
import { getOrder, getShopSettings } from '@/shop/api';
import { useCart } from '@/shop/CartProvider';
import { OrderLines } from '@/shop/OrderLines';
import { OrderSteps } from '@/shop/OrderSteps';
import { orderLabel, stepsDone } from '@/shop/orders';
import { colors, space } from '@/theme/tokens';
import { ButtonLink } from '@/ui/ButtonLink';
import { Chip } from '@/ui/Chip';
import { Headline } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { Screen } from '@/ui/Screen';
import { Body, Lead, Notice } from '@/ui/Text';

/** How many times the page looks again for the payment after coming back from the payment page. */
const RECHECKS = 6;
const RECHECK_MS = 3000;

/** /botiga/comanda/<id>: where the payment page sends the buyer back. Thanks + the four steps. */
export default function OrderScreen() {
  const { allowed } = useRequireRole('user');
  return allowed ? <OrderView /> : null;
}

function OrderView() {
  const { t } = useTranslation();
  const { id, pagament } = useLocalSearchParams<{ id: string; pagament?: string }>();
  const load = useCallback(async () => {
    const [order, settings] = await Promise.all([getOrder(String(id ?? '')), getShopSettings()]);
    return { order, settings };
  }, [id]);
  const { data, reload } = useLoader(load);
  const cart = useCart();
  const [rechecks, setRechecks] = useState(0);
  const order = data?.order;
  const confirming = !!order && pagament === 'ok' && order.status === 'pending';

  // The payment is recorded by a server notice that may land a moment after the buyer is back.
  useEffect(() => {
    if (!confirming || rechecks >= RECHECKS) return;
    const timer = setTimeout(() => {
      setRechecks((n) => n + 1);
      reload();
    }, RECHECK_MS);
    return () => clearTimeout(timer);
  }, [confirming, rechecks, reload]);

  // Paid (or on its way): those lines left the cart on the server; refresh the badge.
  const settled = !!order && (stepsDone(order.status) > 0 || order.status === 'processing');
  const { reload: reloadCart } = cart;
  useEffect(() => {
    if (settled) reloadCart();
  }, [settled, reloadCart]);

  if (!data) {
    return (
      <Screen maxWidth={760}>
        <MonoLabel tone="muted">{t('common.loading')}</MonoLabel>
      </Screen>
    );
  }
  if (!order) {
    return (
      <Screen maxWidth={760}>
        <Body>{t('shop.order.notFound')}</Body>
        <ButtonLink href="/botiga" label={t('shop.order.backToShop')} variant="outline" />
      </Screen>
    );
  }
  const processing = order.status === 'processing';
  const paid = stepsDone(order.status) > 0;
  return (
    <Screen maxWidth={760}>
      <Chip label={t('shop.order.pill', { ref: orderLabel(order) })} kind="mustard" size="md" />
      {paid ? (
        <>
          <Headline line1={t('shop.order.thanks')} line2={t('shop.order.paidAccent')} size="band" level={1} />
          <Lead size={20}>{t('shop.order.sent')}</Lead>
          <OrderSteps order={order} settings={data.settings} />
          <Notice>{t('shop.order.profileNote')}</Notice>
        </>
      ) : processing ? (
        <>
          <Headline line1={t('shop.order.processingTitle')} line2={t('shop.order.processingAccent')} size="band" level={1} />
          <Body>{t('shop.order.processingText')}</Body>
        </>
      ) : confirming ? (
        <Notice>{t('shop.order.confirming')}</Notice>
      ) : (
        <Notice>{t('shop.order.unpaid')}</Notice>
      )}
      <OrderLines order={order} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, borderTopWidth: paid ? 0 : 1, borderTopColor: colors.hairline }}>
        <ButtonLink href="/profile?tab=comandes" label={t('shop.order.seeAll')} variant="outline" />
        <ButtonLink href="/botiga" label={t('shop.order.backToShop')} variant="ghost" />
      </View>
    </Screen>
  );
}
