import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { colors, fonts, radius, space } from '@/theme/tokens';
import { formatCents } from '@/treasury/money';
import { Button } from '@/ui/Button';
import { RemoveLineButton } from '@/ui/RemoveLineButton';
import { StatusBarInset } from '@/ui/StatusBarInset';
import { Body } from '@/ui/Text';

import { colorName, photosFor, variantLabel } from '../../supabase/functions/_shared/shopCatalogue';
import type { CartLine } from './api';
import { CartGlyph, ProductPhoto } from './parts';
import { useCart } from './CartProvider';

/** One cart line in the drawer: photo, name ×qty, variant (or «Mida única»), line price and the bin. */
export function DrawerLine({ line }: { line: CartLine }) {
  const { t } = useTranslation();
  const cart = useCart();
  const p = line.product;
  const variant = p ? variantLabel({ model: line.model, colorName: colorName(p, line.color), size: line.size }) : '';
  return (
    <View style={styles.line}>
      <ProductPhoto path={p ? photosFor(p, line.color).photos[0]?.path : null} style={styles.thumb} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.lineName}>
          {p?.name ?? '—'}
          {line.quantity > 1 ? ` ×${line.quantity}` : ''}
        </Text>
        <Text style={styles.note}>{p?.active ? variant || t('shop.cart.oneSize') : t('shop.cart.unavailable')}</Text>
      </View>
      <Text style={styles.linePrice}>{p?.active ? formatCents(p.priceCents * line.quantity) : ''}</Text>
      <RemoveLineButton name={p?.name ?? '—'} onPress={() => void cart.remove(line)} />
    </View>
  );
}

/**
 * The mini cart: a side drawer from the right (full width on phones) over the scrim, with the
 * lines, the total, «Pagar» (goes to the cart page to review and pay) and «Seguir comprant».
 * Opened by the header's cart button and by every «Afegir al carret».
 */
export function CartDrawerHost() {
  const { t } = useTranslation();
  const { role } = useAuth();
  const cart = useCart();
  if (role === 'anon') return null;
  const lines = cart.lines ?? [];
  const close = cart.closeDrawer;
  return (
    <Modal visible={cart.drawerOpen} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.layer}>
        <Pressable accessibilityLabel={t('shop.cart.close')} focusable={false} onPress={close} style={StyleSheet.flatten([StyleSheet.absoluteFill, styles.scrim])} />
        <View testID="cart-drawer" accessibilityViewIsModal accessibilityLabel={t('shop.cart.title')} style={styles.drawer}>
          <StatusBarInset />
          <View style={styles.head}>
            <View>
              <Text style={styles.headTitle}>{t('shop.cart.title')}</Text>
              <Text style={styles.note}>{t('shop.cart.items', { count: cart.count })}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('shop.cart.close')} onPress={close} style={styles.closeBtn}>
              <Text style={styles.closeX} aria-hidden>
                ×
              </Text>
            </Pressable>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
            {cart.added ? (
              <View style={styles.added}>
                <Body style={{ fontSize: 14 }}>{cart.added}</Body>
              </View>
            ) : null}
            {lines.length === 0 ? (
              <View style={{ paddingVertical: space.lg, alignItems: 'flex-start', gap: space.sm }}>
                <CartGlyph size={28} color={colors.muted} />
                <Body style={{ color: colors.sub }}>{t('shop.cart.empty')}</Body>
              </View>
            ) : (
              lines.map((l) => <DrawerLine key={`${l.productId}|${l.model}|${l.color}|${l.size}`} line={l} />)
            )}
          </ScrollView>
          <View style={styles.foot}>
            {cart.handlingCents > 0 ? (
              <View testID="cart-drawer-handling" style={styles.handlingRow}>
                <Text style={styles.note}>{t('shop.cart.handling')}</Text>
                <Text style={styles.note}>{formatCents(cart.handlingCents)}</Text>
              </View>
            ) : null}
            <View style={styles.totalRow}>
              <Text style={styles.total}>{t('shop.cart.total')}</Text>
              <Text style={styles.total}>{formatCents(cart.payCents)}</Text>
            </View>
            <Text style={styles.note}>{t('shop.cart.pickupFree')}</Text>
            <Button
              label={t('shop.cart.payPlain')}
              variant="accent"
              disabled={lines.length === 0}
              onPress={() => {
                close();
                router.push('/botiga/carret');
              }}
            />
            <Button label={t('shop.cart.keepShopping')} variant="outline" onPress={close} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Header button: the trolley with the item count, opening the drawer. Signed-in users only. */
export function CartButton() {
  const { t } = useTranslation();
  const cart = useCart();
  return (
    <Pressable
      testID="header-cart"
      accessibilityRole="button"
      accessibilityLabel={cart.count > 0 ? t('shop.cart.buttonWithCount', { count: cart.count }) : t('shop.cart.button')}
      onPress={cart.openDrawer}
      style={styles.cartBtn}
    >
      <CartGlyph />
      {cart.count > 0 ? (
        <Text testID="header-cart-count" style={styles.badge}>
          {cart.count}
        </Text>
      ) : null}
    </Pressable>
  );
}

const TAP = 44;

const styles = StyleSheet.create({
  layer: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end' },
  scrim: { backgroundColor: colors.scrim },
  drawer: {
    width: '100%',
    maxWidth: 420,
    height: '100%',
    backgroundColor: colors.paper,
    borderLeftWidth: 1,
    borderColor: colors.ink,
    borderTopLeftRadius: radius.panel,
    borderBottomLeftRadius: radius.panel,
    overflow: 'hidden',
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.ink },
  headTitle: { fontFamily: fonts.display, fontSize: 28, lineHeight: 30, textTransform: 'uppercase', color: colors.ink },
  closeBtn: { width: TAP, height: TAP, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  closeX: { fontFamily: fonts.mono, fontSize: 24, lineHeight: 26, color: colors.ink },
  body: { paddingHorizontal: 20, paddingBottom: space.md },
  added: { marginTop: 14, borderWidth: 1, borderColor: colors.mustard, borderRadius: radius.panel, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: colors.surface },
  line: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  thumb: { width: 64, height: 64, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline },
  lineName: { fontFamily: fonts.condensed, fontSize: 15, lineHeight: 18, textTransform: 'uppercase', color: colors.ink },
  linePrice: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.ink },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.sub },
  foot: { borderTopWidth: 1, borderTopColor: colors.ink, padding: 20, gap: 10, backgroundColor: colors.surface },
  handlingRow: { flexDirection: 'row', justifyContent: 'space-between' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between' },
  total: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.ink },
  cartBtn: { width: TAP, height: TAP, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  badge: {
    position: 'absolute',
    top: -8,
    right: -8,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.mustard,
    color: colors.ink,
    fontFamily: fonts.condensed,
    fontSize: 12,
    lineHeight: 20,
    textAlign: 'center',
    overflow: 'hidden',
  },
});
