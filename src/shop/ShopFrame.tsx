import { Link, router, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, Text, View, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { GearStepper, RemoveLineButton } from '@/material/GearParts';
import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts, layout, radius, space, tracking } from '@/theme/tokens';
import { formatCents } from '@/treasury/money';
import { Button } from '@/ui/Button';
import { Page } from '@/ui/Screen';
import { SectionContainer } from '@/ui/Section';
import { SubTabs } from '@/ui/SubTabs';
import { Body } from '@/ui/Text';

import { colorName, MAX_QUANTITY, photosFor, variantLabel } from '../../supabase/functions/_shared/shopCatalogue';
import type { CartLine } from './api';
import { lineKey } from './cardInfo';
import { useCart } from './CartProvider';
import { LoginGate } from './LoginGate';
import { ProductPhoto } from './parts';

// The Botiga's pages laid out like /material: a wide column, the page tabs, and «La teva comanda»
// beside the content on wide screens (a bar at the bottom on narrower ones).

/** The page column, as /material. */
export const SHOP_MAX_WIDTH = 1320;
/** From this page width «La teva comanda» sits on the right; below, a bar at the bottom. */
export const SHOP_THREE_COLUMNS = 1100;
/** From this width the listing keeps its sidebar (search and categories). */
export const SHOP_WITH_SIDEBAR = 900;
export const SHOP_SIDEBAR_W = 240;
export const SHOP_PANEL_W = 300;
export const SHOP_GAP = 28;

/** Sticky columns on the web (native scroll views have no `position: sticky`). */
export const sticky: ViewStyle = Platform.OS === 'web' ? ({ position: 'sticky', top: 24 } as unknown as ViewStyle) : {};

/** The page's width and what fits: `wide` = panel on the right, `sidebar` = the listing's sidebar. */
export function useShopLayout() {
  const width = useViewportWidth();
  const gutter = clamp(layout.gutter[0], layout.gutter[1], layout.gutter[2], width);
  const content = Math.min(Math.max(width - 2 * gutter, 0), SHOP_MAX_WIDTH);
  return { width, gutter, content, wide: width >= SHOP_THREE_COLUMNS, sidebar: width >= SHOP_WITH_SIDEBAR };
}

const backBox: ViewStyle = { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' };
const backText: TextStyle = { fontFamily: fonts.mono, fontSize: 12, lineHeight: 18, letterSpacing: tracking(12, 0.1), textTransform: 'uppercase', color: colors.ink };

/** «‹ Botiga», «‹ Continuar comprant»: a small mono link back. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href as Href} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={label} style={backBox}>
        <Text style={backText}>{label}</Text>
      </Pressable>
    </Link>
  );
}

type ShopTab = 'products' | 'cart';

/** «Productes · Carret N» under the page's title: each one is a page of its own (orders live in the profile). */
export function ShopTabs({ value }: { value: ShopTab }) {
  const { t } = useTranslation();
  const { count } = useCart();
  return (
    <SubTabs<ShopTab>
      variant="page"
      label={t('shop.tabs.label')}
      value={value}
      onChange={(v) => {
        if (v === value) return;
        router.push(v === 'products' ? '/botiga' : '/botiga/carret');
      }}
      tabs={[
        { value: 'products', label: t('shop.tabs.products') },
        { value: 'cart', label: t('shop.tabs.cart'), badge: count, badgeLabel: t('shop.tabs.cartCount', { count }) },
      ]}
    />
  );
}

/**
 * A Botiga page: `top` (the page header), the tabs (when `tab`), then the content in the page
 * column with `aside` (sticky) on its right on wide screens. On narrower screens `aside` goes
 * under the content when `asideBelow`, and `bar` pins «N articles · total · Comprar» to the bottom.
 */
export function ShopPage({
  top,
  tab,
  aside,
  asideBelow = false,
  bar = false,
  children,
}: {
  top?: ReactNode;
  tab?: ShopTab;
  aside?: ReactNode;
  asideBelow?: boolean;
  bar?: boolean;
  children: ReactNode;
}) {
  const { wide, gutter } = useShopLayout();
  return (
    <View style={styles.page}>
      <Page>
        {top}
        <SectionContainer innerStyle={{ maxWidth: SHOP_MAX_WIDTH + 2 * gutter, paddingTop: space.lg, paddingBottom: 72, gap: space.lg }}>
          {tab ? <ShopTabs value={tab} /> : null}
          {wide && aside ? (
            <View style={styles.columns}>
              <View style={styles.main}>{children}</View>
              <View style={StyleSheet.flatten([styles.aside, sticky])}>{aside}</View>
            </View>
          ) : (
            <>
              {children}
              {asideBelow ? aside : null}
            </>
          )}
        </SectionContainer>
      </Page>
      {bar && !wide ? <OrderBar /> : null}
    </View>
  );
}

/** One line of «La teva comanda»: photo, name, «variant · 2 × 35,00 €», the line total and − N +. */
function PanelLine({ line }: { line: CartLine }) {
  const { t } = useTranslation();
  const cart = useCart();
  const [busy, setBusy] = useState(false);
  const p = line.product;
  if (!p) return null;
  const variant = variantLabel({ model: line.model, colorName: colorName(p, line.color), size: line.size });
  const price = formatCents(p.priceCents);
  const step = async (delta: number) => {
    setBusy(true);
    try {
      const n = line.quantity + delta;
      await (n < 1 ? cart.remove(line) : cart.setQuantity(line, n));
    } catch {
      // The cart reloads on the next change; nothing else to undo.
    } finally {
      setBusy(false);
    }
  };
  return (
    <View testID="order-panel-line" style={styles.line}>
      <ProductPhoto path={photosFor(p, line.color).photos[0]?.path} style={styles.thumb} />
      <View style={styles.lineText}>
        <Text style={styles.lineName} numberOfLines={2}>
          {p.name}
        </Text>
        <Text style={styles.lineSub}>
          {variant ? t('shop.panel.lineVariant', { variant, qty: line.quantity, price }) : t('shop.panel.line', { qty: line.quantity, price })}
        </Text>
      </View>
      <View style={styles.lineEnd}>
        <Text style={styles.lineTotal}>{p.active ? formatCents(p.priceCents * line.quantity) : ''}</Text>
        <View style={styles.lineCtl}>
          <GearStepper name={p.name} value={line.quantity} max={MAX_QUANTITY} onStep={step} compact disabled={busy || !p.active} />
          <RemoveLineButton name={p.name} onPress={() => step(-line.quantity)} disabled={busy} />
        </View>
      </View>
    </View>
  );
}

/**
 * «La teva comanda»: the cart's lines with − N +, the handling fee («Despeses de gestió») when there
 * is one, the total and «Comprar · total» (to the cart page).
 */
export function OrderPanel() {
  const { t } = useTranslation();
  const { role } = useAuth();
  const cart = useCart();
  const [gate, setGate] = useState(false);
  const lines = cart.lines ?? [];
  return (
    <View testID="order-panel" accessibilityLabel={t('shop.panel.title')} style={styles.panel}>
      <Text style={styles.panelTitle} accessibilityRole="header">
        {t('shop.panel.title')}
      </Text>
      {lines.length === 0 ? (
        <Body style={styles.muted}>{t('shop.panel.empty')}</Body>
      ) : (
        <View>
          {lines.map((l) => (
            <PanelLine key={lineKey(l)} line={l} />
          ))}
        </View>
      )}
      {cart.handlingCents > 0 ? (
        <View testID="order-panel-handling" style={styles.handlingRow}>
          <Text style={styles.handlingText}>{t('shop.cart.handling')}</Text>
          <Text style={styles.handlingText}>{formatCents(cart.handlingCents)}</Text>
        </View>
      ) : null}
      <View style={styles.totalRow}>
        <Text style={styles.total}>{t('shop.cart.total')}</Text>
        <Text style={styles.total}>{formatCents(cart.payCents)}</Text>
      </View>
      {role === 'anon' ? (
        <>
          <Body style={styles.muted}>{t('shop.panel.visitor')}</Body>
          <Button label={t('shop.gate.login')} variant="accent" onPress={() => setGate(true)} />
          <LoginGate visible={gate} next="/botiga" onClose={() => setGate(false)} />
        </>
      ) : (
        <Button
          label={cart.count > 0 ? t('shop.panel.buy', { total: formatCents(cart.payCents) }) : t('shop.panel.buyPlain')}
          variant="accent"
          disabled={cart.count === 0}
          onPress={() => router.push('/botiga/carret')}
        />
      )}
      <Text style={styles.note}>{t('shop.panel.note')}</Text>
    </View>
  );
}

/** Phones and medium widths: «2 articles · 16,00 €» (handling fee included) and «Comprar», pinned to the bottom. */
export function OrderBar() {
  const { t } = useTranslation();
  const cart = useCart();
  if (cart.count === 0) return null;
  return (
    <SafeAreaView edges={['bottom']} style={styles.barSafe}>
      <View style={styles.bar} testID="order-bar">
        <Text style={styles.barText} numberOfLines={1}>
          {t('shop.panel.bar', { articles: t('shop.panel.articles', { count: cart.count }), total: formatCents(cart.payCents) })}
        </Text>
        <Button variant="accent" compact label={t('shop.panel.buyPlain')} onPress={() => router.push('/botiga/carret')} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: SHOP_GAP },
  main: { flex: 1, minWidth: 0 },
  aside: { width: SHOP_PANEL_W },
  panel: { gap: space.sm + 4, padding: 20, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.panel, backgroundColor: colors.surface },
  panelTitle: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, textTransform: 'uppercase', color: colors.ink },
  muted: { color: colors.sub, fontSize: 15 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  thumb: { width: 44, height: 44, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline },
  lineText: { flex: 1, minWidth: 0, gap: 2 },
  lineName: { fontFamily: fonts.bodySemiBold, fontSize: 14, lineHeight: 18, color: colors.ink },
  lineSub: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.sub },
  lineEnd: { alignItems: 'flex-end', gap: 4 },
  lineCtl: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  lineTotal: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink },
  handlingRow: { flexDirection: 'row', justifyContent: 'space-between' },
  handlingText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18, color: colors.ink },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.ink, paddingTop: 12 },
  total: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, color: colors.ink },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.sub },
  barSafe: { backgroundColor: colors.ink },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm + 4 },
  barText: { flex: 1, minWidth: 0, fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 20, color: colors.paper },
});
