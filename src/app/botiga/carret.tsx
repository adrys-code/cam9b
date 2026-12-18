import { Link, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useLoader } from '@/lib/useLoader';
import { getShopSettings, ShopError, type CartLine } from '@/shop/api';
import { lineKey } from '@/shop/cardInfo';
import { useCart } from '@/shop/CartProvider';
import { LoginGate } from '@/shop/LoginGate';
import { Price, ProductPhoto } from '@/shop/parts';
import { payCart } from '@/shop/pay';
import { QuantityStepper } from '@/shop/ProductDetail';
import { EditablePageHeader } from '@/sections/EditablePageHeader';
import { BackLink, ShopPage } from '@/shop/ShopFrame';
import { colors, fonts, radius, space } from '@/theme/tokens';
import { formatCents } from '@/treasury/money';
import { RemoveLineButton } from '@/ui/RemoveLineButton';
import { Button } from '@/ui/Button';
import { ButtonLink } from '@/ui/ButtonLink';
import { toLang } from '@/ui/dateFormat';
import { MonoLabel } from '@/ui/MonoLabel';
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
  const photo = <ProductPhoto path={p ? photosFor(p, line.color).photos[0]?.path : null} style={{ width: '100%', height: '100%' }} />;
  return (
    <View testID="cart-line" style={styles.line}>
      {p ? (
        <Link href={`/botiga/${p.slug}` as Href} asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={p.name} style={thumbLink}>
            {photo}
          </Pressable>
        </Link>
      ) : (
        <View style={thumbLink}>{photo}</View>
      )}
      <View style={styles.lineBody}>
        <Text style={styles.lineName}>{p?.name ?? '—'}</Text>
        <Body style={styles.sub}>{p?.active ? variant || t('shop.cart.oneSize') : t('shop.cart.unavailable')}</Body>
        <View style={styles.lineActions}>
          {p?.active ? <QuantityStepper value={line.quantity} onChange={(n) => run(() => cart.setQuantity(line, n))} /> : null}
          <RemoveLineButton name={p?.name ?? '—'} disabled={busy} onPress={() => run(() => cart.remove(line))} />
        </View>
      </View>
      {p?.active ? (
        <View style={styles.lineEnd}>
          <Price size={20}>{formatCents(p.priceCents * line.quantity)}</Price>
          <Text style={styles.sub}>{t('shop.panel.line', { qty: line.quantity, price: formatCents(p.priceCents) })}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * /botiga/carret: the cart as its own page, like the rest of the Botiga: big rows on the left and
 * the «Resum» (sticky) on the right with «Pagar». Registered users only; visitors are asked to sign in.
 */
export default function CartScreen() {
  const { t, i18n } = useTranslation();
  const lang = toLang(i18n.language);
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
  const filled = role !== 'anon' && cart.lines !== null && lines.length > 0;
  const summary = filled ? (
    <View testID="cart-summary" style={styles.sum}>
      <Text style={styles.sumTitle} accessibilityRole="header">
        {t('shop.cart.summary')}
      </Text>
      <View style={styles.row}>
        <Body>{t('shop.cart.articles')}</Body>
        <Body>{String(cart.count)}</Body>
      </View>
      <View style={styles.row}>
        <Body>{t('shop.cart.pickup')}</Body>
        <Body>{t('shop.cart.free')}</Body>
      </View>
      {cart.handlingCents > 0 ? (
        <View testID="cart-summary-handling" style={styles.row}>
          <Body>{t('shop.cart.handling')}</Body>
          <Body>{formatCents(cart.handlingCents)}</Body>
        </View>
      ) : null}
      <View style={[styles.row, styles.totalRow]}>
        <Text style={styles.total}>{t('shop.cart.total')}</Text>
        <Text style={styles.total}>{formatCents(cart.payCents)}</Text>
      </View>
      {broken ? <Notice tone="error">{t('shop.checkout.errors.unavailable')}</Notice> : null}
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      <Button
        testID="cart-pay"
        label={t('shop.cart.pay', { total: formatCents(cart.payCents) })}
        variant="accent"
        loading={busy}
        disabled={busy || broken}
        onPress={pay}
        style={{ marginTop: space.sm }}
      />
      <Text style={styles.note}>{t('shop.cart.payNote', { lead })}</Text>
      <Text style={styles.note}>{t('shop.cart.buyingAs', { name: profile?.full_name || '—', email: session?.user?.email ?? '' })}</Text>
    </View>
  ) : null;

  return (
    <ShopPage top={<EditablePageHeader address="botiga/capcalera" />} tab="cart" aside={summary} asideBelow>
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
        <View>
          <View style={styles.lines}>
            {lines.map((l) => (
              <CartRow key={lineKey(l)} line={l} />
            ))}
          </View>
          <BackLink href="/botiga" label={t('shop.cart.continue')} />
        </View>
      )}
    </ShopPage>
  );
}

// Link children take one flat style object.
const thumbLink: ViewStyle = { width: 96, height: 96, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, overflow: 'hidden' };

const styles = StyleSheet.create({
  empty: { padding: 40, alignItems: 'center', gap: space.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.hairline, borderRadius: radius.panel },
  lines: { borderTopWidth: 1, borderTopColor: colors.ink, marginBottom: space.sm },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  lineBody: { flex: 1, minWidth: 0, gap: 4 },
  lineName: { fontFamily: fonts.condensed, fontSize: 18, lineHeight: 21, textTransform: 'uppercase', color: colors.ink },
  lineActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 6 },
  lineEnd: { alignItems: 'flex-end', gap: 2 },
  sub: { color: colors.sub, fontSize: 14 },
  sum: { gap: 4, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.panel, backgroundColor: colors.surface, padding: 20 },
  sumTitle: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, textTransform: 'uppercase', color: colors.ink, marginBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  totalRow: { borderTopWidth: 1, borderTopColor: colors.ink, marginTop: 8, paddingTop: 12 },
  total: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.ink },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.sub, marginTop: 6 },
});
