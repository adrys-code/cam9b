import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useLoader } from '@/lib/useLoader';
import { EditablePageHeader } from '@/sections/EditablePageHeader';
import { listCategories, listProducts } from '@/shop/api';
import { simpleLine } from '@/shop/cardInfo';
import { useCart } from '@/shop/CartProvider';
import { catalogueView, categoryName } from '@/shop/categories';
import { CategoryChips } from '@/shop/CategoryChips';
import { LoginGate } from '@/shop/LoginGate';
import { PickupNote } from '@/shop/PickupNote';
import { ShopCard, ShopCardFiller } from '@/shop/ShopCard';
import { OrderPanel, ShopPage, SHOP_GAP, SHOP_PANEL_W, SHOP_SIDEBAR_W, sticky, useShopLayout } from '@/shop/ShopFrame';
import { colors, radius, space } from '@/theme/tokens';
import { rowsOf } from '@/ui/cardGrid';
import { CategoryList } from '@/ui/CategoryList';
import { MonoLabel } from '@/ui/MonoLabel';
import { Pager } from '@/ui/Pager';
import { pageOf, pageSize } from '@/ui/paging';
import { StableHeight } from '@/ui/StableHeight';
import { Body } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import type { ShopProduct } from '../../../supabase/functions/_shared/shopCatalogue';

const firstParam = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** About this many cards a page, rounded up to full rows. */
const CARDS_PER_PAGE = 8;

// Lower case without accents, so «polar» finds «Polar» and «tassa» finds «Tassa».
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * /botiga: the club's shop, laid out like /material. Search and categories on the left (chips on
 * top on narrow screens), compact cards in the middle, a page at a time, and «La teva comanda» on
 * the right (a bar at the bottom on narrower screens). Anyone browses; buying needs an account.
 * The chosen category lives in `?cat=<slug>` (shareable).
 */
export default function ShopScreen() {
  const { t, i18n } = useTranslation();
  const { role } = useAuth();
  const cart = useCart();
  const { content, wide, sidebar } = useShopLayout();
  const cat = firstParam(useLocalSearchParams<{ cat?: string }>().cat);
  const { data: products } = useLoader(listProducts);
  const { data: categories } = useLoader(listCategories);
  const [query, setQuery] = useState('');
  const [paging, setPaging] = useState({ key: '', page: 0 });
  const [gate, setGate] = useState(false);
  const view = catalogueView(products ?? [], categories ?? [], cat);
  const lang = i18n.language;

  const q = fold(query.trim());
  const shown = q ? view.products.filter((p) => fold(p.name).includes(q)) : view.products;
  const showCategory = !view.selected;

  // Cards per row in the catalogue column: as many of at least `min` px as fit, never fewer than two.
  const mainWidth = wide ? content - SHOP_SIDEBAR_W - SHOP_PANEL_W - 2 * SHOP_GAP : sidebar ? content - SHOP_SIDEBAR_W - SHOP_GAP : content;
  const gap = sidebar ? 12 : space.sm;
  const min = sidebar ? 160 : 140;
  const columns = Math.max(2, Math.floor((mainWidth + gap) / (min + gap)));
  const pageKey = `${view.selected?.slug ?? ''}|${q}`;
  const size = pageSize('cards', columns, CARDS_PER_PAGE);
  const pg = pageOf(shown, paging.key === pageKey ? paging.page : 0, size);
  const fillers = shown.length === 0 ? 0 : size - pg.items.length;

  // A product without options is one cart line with no model, colour or size.
  const item = (p: ShopProduct) => ({ productId: p.id, model: '', color: '', size: '', quantity: 1 });
  const add = async (p: ShopProduct) => {
    if (role === 'anon') return setGate(true);
    await cart.add(item(p), t('shop.product.added', { name: p.name }), { drawer: false });
  };

  const options = [
    { value: '', label: t('shop.catalogue.all'), count: view.total },
    ...view.chips.map((c) => ({ value: c.category.slug, label: categoryName(c.category, lang), count: c.count })),
  ];
  const pick = (slug: string | null) => router.setParams({ cat: slug || undefined });
  const search = (
    <TextField
      label={t('shop.catalogue.search')}
      placeholder={t('shop.catalogue.searchPlaceholder')}
      value={query}
      onChangeText={setQuery}
      autoCorrect={false}
    />
  );

  const catalogue =
    products === undefined ? (
      <MonoLabel tone="muted">{t('shop.catalogue.loading')}</MonoLabel>
    ) : view.total === 0 ? (
      <Body>{t('shop.catalogue.empty')}</Body>
    ) : (
      <View style={styles.catalogue}>
        {/* Never shorter than a full page: a short page or a small category keep the footer put. */}
        <StableHeight resetKey={`${columns}|${sidebar}|${wide}`} testID="catalogue-page">
          {shown.length === 0 ? (
            <Body>{t('shop.catalogue.noMatch')}</Body>
          ) : (
            <View style={{ gap }}>
              {rowsOf([...pg.items, ...Array<null>(fillers).fill(null)], columns).map((row, r) => (
                <View key={r} style={[styles.row, { marginHorizontal: -gap / 2 }]}>
                  {row.map((p, c) => {
                    const category = showCategory && p ? view.categoryOf(p) : null;
                    return (
                      <View key={p?.id ?? `filler-${c}`} style={{ width: `${100 / columns}%`, paddingHorizontal: gap / 2 }}>
                        {p ? (
                          <ShopCard
                            product={p}
                            category={category ? categoryName(category, lang) : showCategory ? ' ' : undefined}
                            line={simpleLine(cart.lines, p.id)}
                            onAdd={() => add(p)}
                            onQuantity={(n) => cart.setQuantity(item(p), n)}
                            onRemove={() => cart.remove(item(p))}
                          />
                        ) : (
                          <ShopCardFiller category={showCategory} />
                        )}
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          )}
        </StableHeight>
        <Pager page={pg.page} pageCount={pg.pageCount} onChange={(page) => setPaging({ key: pageKey, page })} />
        <PickupNote />
      </View>
    );

  const body = sidebar ? (
    <View style={styles.columns}>
      <View style={StyleSheet.flatten([styles.sidebar, sticky])}>
        {search}
        {view.chips.length > 0 ? (
          <CategoryList
            label={t('shop.catalogue.categories')}
            options={options}
            value={view.selected?.slug ?? ''}
            onChange={pick}
            optionLabel={(c) => t('shop.catalogue.chip', { name: c.label, count: c.count })}
          />
        ) : null}
      </View>
      <View style={styles.main}>{catalogue}</View>
    </View>
  ) : (
    <View style={styles.block}>
      {view.chips.length > 0 ? (
        <CategoryChips
          compact
          value={view.selected?.slug ?? null}
          onChange={pick}
          chips={options.map((o) => ({ value: o.value || null, label: o.label, count: o.count }))}
        />
      ) : null}
      {search}
      {catalogue}
    </View>
  );

  return (
    <ShopPage top={<EditablePageHeader address="botiga/capcalera" />} tab="products" aside={<OrderPanel />} bar>
      {body}
      <LoginGate visible={gate} next="/botiga" onClose={() => setGate(false)} />
    </ShopPage>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: SHOP_GAP },
  sidebar: {
    width: SHOP_SIDEBAR_W,
    gap: space.md,
    padding: space.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  main: { flex: 1, minWidth: 0 },
  block: { gap: space.md },
  catalogue: { gap: 22 },
  row: { flexDirection: 'row' },
});
