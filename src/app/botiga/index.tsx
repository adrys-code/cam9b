import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useLoader } from '@/lib/useLoader';
import { useViewportWidth } from '@/public/useWide';
import { EditablePageHeader } from '@/sections/EditablePageHeader';
import { listCategories, listProducts } from '@/shop/api';
import { catalogueView, categoryName } from '@/shop/categories';
import { CategoryChips } from '@/shop/CategoryChips';
import { PickupNote } from '@/shop/PickupNote';
import { ProductCard } from '@/shop/ProductCard';
import { clamp, colors, fonts } from '@/theme/tokens';
import { MonoLabel } from '@/ui/MonoLabel';
import { Page } from '@/ui/Screen';
import { Cell, Grid, SectionContainer } from '@/ui/Section';
import { Body } from '@/ui/Text';

const firstParam = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * /botiga: the club's shop. Anyone browses; buying needs an account (the product page asks).
 * Category chips filter the grid; the chosen one lives in `?cat=<slug>` (shareable).
 */
export default function ShopScreen() {
  const { t, i18n } = useTranslation();
  const width = useViewportWidth();
  const cat = firstParam(useLocalSearchParams<{ cat?: string }>().cat);
  const { data: products } = useLoader(listProducts);
  const { data: categories } = useLoader(listCategories);
  const view = catalogueView(products ?? [], categories ?? [], cat);
  const lang = i18n.language;
  // Phones: two small cards per row, as in the mockup.
  const phone = width > 0 && width < 600;
  return (
    <Page>
      <EditablePageHeader address="botiga/capcalera" />
      <SectionContainer innerStyle={{ paddingVertical: clamp(40, 6, 72, width), gap: 40 }}>
        {products === undefined ? (
          <MonoLabel tone="muted">{t('shop.catalogue.loading')}</MonoLabel>
        ) : view.total === 0 ? (
          <Body>{t('shop.catalogue.empty')}</Body>
        ) : (
          <View>
            <View style={styles.toolbar}>
              <MonoLabel>{t('shop.catalogue.label')}</MonoLabel>
              <Text style={styles.count}>{t('shop.catalogue.count', { count: view.products.length })}</Text>
            </View>
            {view.chips.length > 0 ? (
              <View style={styles.chips}>
                <CategoryChips
                  compact={phone}
                  value={view.selected?.slug ?? null}
                  onChange={(slug) => router.setParams({ cat: slug ?? undefined })}
                  chips={[
                    { value: null, label: t('shop.catalogue.all'), count: view.total },
                    ...view.chips.map((c) => ({ value: c.category.slug, label: categoryName(c.category, lang), count: c.count })),
                  ]}
                />
              </View>
            ) : null}
            <Grid gap={phone ? 12 : 24}>
              {view.products.map((p) => {
                const category = view.selected ? null : view.categoryOf(p);
                return (
                  <Cell key={p.id} basis={phone ? 140 : 260} style={{ maxWidth: phone ? undefined : 420 }}>
                    <ProductCard product={p} compact={phone} category={category ? categoryName(category, lang) : undefined} />
                  </Cell>
                );
              })}
              {/* Fillers keep the last row's cards the same width as the others. */}
              {[0, 1, 2].map((i) => (
                <View key={`f${i}`} style={{ flexGrow: 1, flexShrink: 1, flexBasis: phone ? 140 : 260, maxWidth: phone ? undefined : 420, height: 0 }} />
              ))}
            </Grid>
          </View>
        )}
        <PickupNote />
      </SectionContainer>
    </Page>
  );
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 18 },
  count: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  chips: { marginBottom: 24 },
});
