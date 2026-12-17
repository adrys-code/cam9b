import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useLoader } from '@/lib/useLoader';
import { getProduct, getShopSettings } from '@/shop/api';
import { ProductDetail } from '@/shop/ProductDetail';
import { MonoLabel } from '@/ui/MonoLabel';
import { Screen } from '@/ui/Screen';
import { Body } from '@/ui/Text';
import { TextLink } from '@/ui/TextLink';

/** /botiga/<slug>: one product, with its variants and «Afegir al carret». */
export default function ProductScreen() {
  const { t } = useTranslation();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const load = useCallback(async () => {
    const [product, settings] = await Promise.all([getProduct(String(slug ?? '')), getShopSettings()]);
    return { product, settings };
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
  // Keyed by product: another product starts with its own choice.
  return <ProductDetail key={data.product.id} product={data.product} settings={data.settings} />;
}
