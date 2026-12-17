import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useLoader } from '@/lib/useLoader';
import { getProduct, getShopSettings, listCategories } from '@/shop/api';
import { categoryName } from '@/shop/categories';
import { ProductDetail } from '@/shop/ProductDetail';
import { MonoLabel } from '@/ui/MonoLabel';
import { Screen } from '@/ui/Screen';
import { Body } from '@/ui/Text';
import { TextLink } from '@/ui/TextLink';

/** /botiga/<slug>: one product, with its variants and «Afegir a la comanda». */
export default function ProductScreen() {
  const { t, i18n } = useTranslation();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const load = useCallback(async () => {
    const [product, settings, categories] = await Promise.all([getProduct(String(slug ?? '')), getShopSettings(), listCategories().catch(() => [])]);
    return { product, settings, categories };
  }, [slug]);
  const { data } = useLoader(load);
  if (!data) {
    return (
      <Screen>
        <MonoLabel tone="muted">{t('common.loading')}</MonoLabel>
      </Screen>
    );
  }
  if (!data.product || !data.product.active) {
    return (
      <Screen>
        <Body>{t('shop.product.notFound')}</Body>
        <TextLink href="/botiga" label={t('shop.product.back')} />
      </Screen>
    );
  }
  const category = data.categories.find((c) => c.id === data.product?.categoryId);
  // Keyed by product: another product starts with its own choice.
  return (
    <ProductDetail
      key={data.product.id}
      product={data.product}
      settings={data.settings}
      category={category ? categoryName(category, i18n.language) : undefined}
    />
  );
}
