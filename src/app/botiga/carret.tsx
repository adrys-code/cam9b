import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useLoader } from '@/lib/useLoader';
import { useViewportWidth } from '@/public/useWide';
import { getShopSettings, ShopError, type CartLine } from '@/shop/api';
import { useCart } from '@/shop/CartProvider';
import { LoginGate } from '@/shop/LoginGate';
import { Price, ProductPhoto } from '@/shop/parts';
import { payCart } from '@/shop/pay';
import { QuantityStepper } from '@/shop/ProductDetail';
import { clamp, colors, fonts, radius, space } from '@/theme/tokens';
import { formatCents } from '@/treasury/money';
import { Button } from '@/ui/Button';
import { ButtonLink } from '@/ui/ButtonLink';
import { toLang } from '@/ui/dateFormat';
import { MonoLabel } from '@/ui/MonoLabel';
import { PageHeader } from '@/ui/PageTop';
import { Page } from '@/ui/Screen';
import { SectionContainer } from '@/ui/Section';
import { Body, Notice } from '@/ui/Text';

import { colorName, photosFor, variantLabel } from '../../../supabase/functions/_shared/shopCatalogue';

function CartRow({ line }: { line: CartLine }) {
  const { t } = useTranslation();
  const cart = useCart();
  const [busy, setBusy] = useState(false);
  const p = line.product;
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };
  const variant = p ? variantLabel({ model: line.model, colorName: colorName(p, line.color), size: line.size }) : '';
  return (
    <View testID="cart-line" style={styles.line}>
      <ProductPhoto path={p ? photosFor(p, line.color).photos[0]?.path : null} style={styles.thumb} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.lineName}>{p?.name ?? '—'}</Text>
        <Body style={styles.sub}>{p?.active ? variant || t('shop.cart.oneSize') : t('shop.cart.unavailable')}</Body>
        <View style={styles.lineActions}>
          {p?.active ? <QuantityStepper value={line.quantity} onChange={(n) => run(() => cart.setQuantity(line, n))} /> : null}
          <Button label={t('shop.cart.remove')} variant="ghost" compact disabled={busy} onPress={() => run(() => cart.remove(line))} />
        </View>
      </View>
      <Price size={20}>{p?.active ? formatCents(p.priceCents * line.quantity) : ''}</Price>
    </View>
  );
}

/** /botiga/carret: review the cart and pay (registered users; visitors are asked to sign in). */
export default function CartScreen() {
  const { t, i18n } = useTranslation();
  const lang = toLang(i18n.language);
  const width = useViewportWidth();
  const { role, profile, session } = useAuth();
  const cart = useCart();
  const { data: settings } = useLoader(getShopSettings);
  const { pagament } = useLocalSearchParams<{ pagament?: string }>();
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [gate, setGate] = useState(false);
  const { reload } = cart;

  // Back from a cancelled payment page, or opened from another tab: show the current cart.
  useEffect(() => {
    reload();
  }, [reload]);

  const lines = cart.lines ?? [];
  const broken = lines.some((l) => !l.product?.active);
  const pay = async () => {
    setBusy(true);
    setErrorKey(null);
    try {
      await payCart();
    } catch (e) {
      setErrorKey(e instanceof ShopError ? e.key : 'shop.checkout.errors.error');
      reload();
    } finally {
      setBusy(false);
    }
  };

  const lead = settings?.leadTime[lang] ?? '';
  return (
    <Page>
      <PageHeader title={{ line1: t('shop.cart.title'), line2: t('shop.cart.accent') }} />
      <SectionContainer innerStyle={{ paddingBottom: clamp(56, 7, 104, width) }}>
        {pagament === 'cancel' ? <Notice>{t('shop.cart.cancelled')}</Notice> : null}
        {role === 'anon' ? (
          <View style={styles.empty}>
            <Body>{t('shop.gate.text')}</Body>
            <Button label={t('shop.gate.login')} variant="accent" onPress={() => setGate(true)} />
            <LoginGate visible={gate} next="/botiga/carret" onClose={() => setGate(false)} />
          </View>
        ) : cart.lines === null ? (
          <MonoLabel tone="muted">{t('common.loading')}</MonoLabel>
        ) : lines.length === 0 ? (
          <View style={styles.empty}>
            <Body>{t('shop.cart.empty')}</Body>
            <ButtonLink href="/botiga" label={t('shop.cart.goShop')} variant="outline" />
          </View>
        ) : (
          <View style={styles.cols}>
            <View style={styles.lines}>
              {lines.map((l) => (
                <CartRow key={`${l.productId}|${l.model}|${l.color}|${l.size}`} line={l} />
              ))}
            </View>
            <View testID="cart-summary" style={styles.sum}>
              <MonoLabel>{t('shop.cart.summary')}</MonoLabel>
              <View style={styles.row}>
                <Body>{t('shop.cart.products')}</Body>
                <Body>{formatCents(cart.totalCents)}</Body>
              </View>
              <View style={styles.row}>
                <Body>{t('shop.cart.pickup')}</Body>
                <Body>{formatCents(0)}</Body>
              </View>
              <View style={[styles.row, styles.totalRow]}>
                <Text style={styles.total}>{t('shop.cart.total')}</Text>
                <Text style={styles.total}>{formatCents(cart.totalCents)}</Text>
              </View>
              <View style={{ gap: space.sm, marginTop: space.md }}>
                <MonoLabel>{t('shop.cart.delivery')}</MonoLabel>
                <View style={styles.radio} accessibilityRole="radio" accessibilityState={{ checked: true }}>
                  <View style={styles.dot}>
                    <View style={styles.dotIn} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Body style={{ fontFamily: fonts.bodySemiBold }}>{t('shop.cart.pickup')}</Body>
                    <Body style={styles.sub}>{t('shop.cart.pickupDetail', { lead })}</Body>
                  </View>
                </View>
              </View>
              {broken ? <Notice tone="error">{t('shop.checkout.errors.unavailable')}</Notice> : null}
              {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
              <Button
                testID="cart-pay"
                label={t('shop.cart.pay', { total: formatCents(cart.totalCents) })}
                variant="accent"
                loading={busy}
                disabled={busy || broken}
                onPress={pay}
                style={{ marginTop: space.md }}
              />
              <Body style={styles.sub}>
                {t('shop.cart.buyingAs', { name: profile?.full_name || '—', email: session?.user?.email ?? '' })}
              </Body>
            </View>
          </View>
        )}
      </SectionContainer>
    </Page>
  );
}

const styles = StyleSheet.create({
  empty: { padding: 40, alignItems: 'center', gap: space.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.hairline, borderRadius: radius.panel },
  cols: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 48, rowGap: 24, alignItems: 'flex-start' },
  lines: { flexGrow: 1, flexShrink: 1, flexBasis: 380, minWidth: 0 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  thumb: { width: 88, height: 88, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline },
  lineName: { fontFamily: fonts.condensed, fontSize: 18, lineHeight: 21, textTransform: 'uppercase', color: colors.ink },
  lineActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginTop: 6 },
  sub: { color: colors.sub, fontSize: 14 },
  sum: { flexGrow: 1, flexShrink: 1, flexBasis: 380, minWidth: 0, gap: 4, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.panel, backgroundColor: colors.surface, padding: 24 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  totalRow: { borderTopWidth: 1, borderTopColor: colors.ink, marginTop: 8, paddingTop: 14 },
  total: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.ink },
  radio: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.control, padding: 14 },
  dot: { width: 18, height: 18, marginTop: 3, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  dotIn: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: colors.ink },
});
