import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLoader } from '@/lib/useLoader';
import { useViewportWidth } from '@/public/useWide';
import { EditablePageHeader } from '@/sections/EditablePageHeader';
import { listProducts } from '@/shop/api';
import { PickupNote } from '@/shop/PickupNote';
import { ProductCard } from '@/shop/ProductCard';
import { clamp } from '@/theme/tokens';
import { MonoLabel } from '@/ui/MonoLabel';
import { Page } from '@/ui/Screen';
import { Cell, Grid, SectionContainer } from '@/ui/Section';
import { Body } from '@/ui/Text';

/** /botiga: the club's shop. Anyone browses; buying needs an account (the product page asks). */
export default function ShopScreen() {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const { data: products } = useLoader(listProducts);
  const visible = (products ?? []).filter((p) => p.active);
  // Phones: two small cards per row, as in the mockup.
  const phone = width > 0 && width < 600;
  return (
    <Page>
      <EditablePageHeader address="botiga/capcalera" />
      <SectionContainer innerStyle={{ paddingVertical: clamp(40, 6, 72, width), gap: 40 }}>
        {products === undefined ? (
          <MonoLabel tone="muted">{t('shop.catalogue.loading')}</MonoLabel>
        ) : visible.length === 0 ? (
          <Body>{t('shop.catalogue.empty')}</Body>
        ) : (
          <Grid gap={phone ? 12 : 24}>
            {visible.map((p) => (
              <Cell key={p.id} basis={phone ? 140 : 260} style={{ maxWidth: phone ? undefined : 420 }}>
                <ProductCard product={p} compact={phone} />
              </Cell>
            ))}
            {/* Fillers keep the last row's cards the same width as the others. */}
            {[0, 1, 2].map((i) => (
              <View key={`f${i}`} style={{ flexGrow: 1, flexShrink: 1, flexBasis: phone ? 140 : 260, maxWidth: phone ? undefined : 420, height: 0 }} />
            ))}
          </Grid>
        )}
        <PickupNote />
      </SectionContainer>
    </Page>
  );
}
