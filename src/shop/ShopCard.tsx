import { Link, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { GearStepper } from '@/material/GearParts';
import { colors, fonts, radius, space, tracking } from '@/theme/tokens';
import { formatCents } from '@/treasury/money';
import { Button } from '@/ui/Button';
import { ButtonLink } from '@/ui/ButtonLink';

import { MAX_QUANTITY, type ShopProduct } from '../../supabase/functions/_shared/shopCatalogue';
import type { CartLine } from './api';
import { hasOptions, variantHint } from './cardInfo';
import { Price, ProductPhoto } from './parts';

type Props = {
  product: ShopProduct;
  /** Under «Tot»: the product's category, small over its name. */
  category?: string;
  /** Its line in the cart, for a product without options (null when not in it). */
  line: CartLine | null;
  /** «Afegir»: adds one (or asks a visitor to sign in). */
  onAdd: () => Promise<void>;
  onQuantity: (quantity: number) => Promise<void>;
  onRemove: () => Promise<void>;
};

// Link children take one flat style object.
const photoLink: ViewStyle = { width: '100%', aspectRatio: 1 };
const nameLink: ViewStyle = { alignSelf: 'stretch' };

/**
 * A compact catalogue card (/botiga): photo and name open the product, the variants in a few words,
 * the price, and an explicit button: «Triar» (opens the product) when it has options, else
 * «Afegir», then − N + and «Treure». The card itself does nothing when tapped. While a change is on
 * its way the buttons wait, so quick taps never count from an old quantity.
 */
export function ShopCard({ product, category, line, onAdd, onQuantity, onRemove }: Props) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const href = `/botiga/${product.slug}` as Href;
  const options = hasOptions(product);
  const qty = line?.quantity ?? 0;
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch {
      // The cart shows what was saved; a failed tap just leaves it as it was.
    } finally {
      setBusy(false);
    }
  };
  const hint = variantHint(product, t);
  return (
    <View testID={`shop-card-${product.slug}`} style={qty > 0 ? styles.cardOn : styles.card}>
      <Link href={href} asChild>
        <Pressable testID={`product-${product.slug}`} accessibilityRole="link" accessibilityLabel={`${product.name}, ${formatCents(product.priceCents)}`} style={photoLink}>
          <ProductPhoto path={product.photos[0]?.path} style={{ width: '100%', height: '100%' }} />
        </Pressable>
      </Link>
      <View style={styles.body}>
        {category ? (
          <Text style={styles.category} numberOfLines={1}>
            {category}
          </Text>
        ) : null}
        <Link href={href} asChild>
          <Pressable accessibilityRole="link" style={nameLink}>
            <Text style={styles.name} numberOfLines={2}>
              {product.name}
            </Text>
          </Pressable>
        </Link>
        <Price size={17}>{formatCents(product.priceCents)}</Price>
        <View style={styles.status}>
          {qty > 0 ? (
            <GearStepper
              name={product.name}
              value={qty}
              max={MAX_QUANTITY}
              compact
              disabled={busy}
              onStep={(d) => run(() => (qty + d < 1 ? onRemove() : onQuantity(qty + d)))}
            />
          ) : (
            <Text style={styles.hint} numberOfLines={1}>
              {hint}
            </Text>
          )}
        </View>
      </View>
      <View style={styles.foot}>
        {options ? (
          <ButtonLink href={href} pill block variant="outline" label={t('shop.card.choose')} accessibilityLabel={t('shop.card.chooseLabel', { name: product.name })} />
        ) : qty > 0 ? (
          <Button pill variant="primary" label={t('shop.card.remove')} accessibilityLabel={t('shop.card.removeLabel', { name: product.name })} disabled={busy} onPress={() => run(onRemove)} />
        ) : (
          <Button pill variant="outline" label={t('shop.card.add')} accessibilityLabel={t('shop.card.addLabel', { name: product.name })} disabled={busy} onPress={() => run(onAdd)} />
        )}
      </View>
    </View>
  );
}

/** An empty, invisible card: pads a short page to full rows, so the page keeps its height. */
export function ShopCardFiller({ category }: { category: boolean }) {
  return (
    <View testID="shop-card-filler" style={styles.filler} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={photoLink} />
      <View style={styles.body}>
        {category ? <Text style={styles.category}> </Text> : null}
        <Text style={styles.name} numberOfLines={2}>
          {' '}
        </Text>
        <Price size={17}> </Price>
        <View style={styles.status} />
      </View>
      <View style={styles.foot}>
        <View style={styles.buttonSpace} />
      </View>
    </View>
  );
}

const card = {
  flex: 1,
  backgroundColor: colors.surface,
  borderColor: colors.hairline,
  borderWidth: 1.5,
  borderRadius: radius.card,
  overflow: 'hidden',
} as const;

const styles = StyleSheet.create({
  card,
  cardOn: { ...card, borderColor: colors.ink, outlineColor: colors.mustard, outlineWidth: 2, outlineStyle: 'solid' },
  filler: { ...card, opacity: 0, borderColor: 'transparent', backgroundColor: 'transparent' },
  body: { paddingHorizontal: space.sm + 2, paddingTop: space.sm, gap: 4 },
  category: { fontFamily: fonts.mono, fontSize: 10, lineHeight: 14, letterSpacing: tracking(10, 0.1), textTransform: 'uppercase', color: colors.muted },
  // Always two lines tall, so one- and two-line names keep the cards level.
  name: { minHeight: 36, fontFamily: fonts.bodySemiBold, fontSize: 14, lineHeight: 18, color: colors.ink },
  status: { minHeight: 38, justifyContent: 'center', alignItems: 'flex-start' },
  hint: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, color: colors.sub },
  foot: { padding: space.sm, paddingTop: 4, marginTop: 'auto' },
  /** A compact button's height (`buttonStyles.compact`). */
  buttonSpace: { height: 40 },
});
