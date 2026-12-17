import { Link, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { colors, fonts, radius, tracking } from '@/theme/tokens';
import { formatCents } from '@/treasury/money';

import { allColors, modelsOf, sizesOf, type ShopProduct } from '../../supabase/functions/_shared/shopCatalogue';
import { MonoPill, Price, ProductPhoto, Swatch } from './parts';

/** "XS–XL · home i dona", "XS–XL", "mida única". */
export function sizesPill(p: ShopProduct, t: (k: string) => string): string {
  const sizes = sizesOf(p);
  if (sizes.length === 0) return t('shop.catalogue.oneSize');
  const range = sizes.length === 1 ? sizes[0] : `${sizes[0]}–${sizes[sizes.length - 1]}`;
  const models = modelsOf(p).map((m) => m.toLowerCase());
  if (models.length < 2) return range;
  return `${range} · ${models.slice(0, -1).join(', ')} ${t('shop.catalogue.and')} ${models[models.length - 1]}`;
}

// One flat style object: it goes to a <Link asChild> child.
const cardStyle: ViewStyle = {
  flex: 1,
  backgroundColor: colors.surface,
  borderWidth: 1,
  borderColor: colors.ink,
  borderRadius: radius.card,
  overflow: 'hidden',
};

/**
 * A catalogue card: square photo on white, sizes pill, name, price and the colour dots.
 * `category` (the catalogue under «Tot») goes above the name in small mono caps.
 */
export function ProductCard({ product, compact = false, category }: { product: ShopProduct; compact?: boolean; category?: string }) {
  const { t } = useTranslation();
  const dots = allColors(product);
  return (
    <Link href={`/botiga/${product.slug}` as Href} asChild>
      <Pressable testID={`product-${product.slug}`} accessibilityRole="link" accessibilityLabel={`${product.name}, ${formatCents(product.priceCents)}`} style={cardStyle}>
        <ProductPhoto path={product.photos[0]?.path} style={{ aspectRatio: 1, width: '100%' }} />
        <View style={compact ? styles.bodyCompact : styles.body}>
          {compact ? null : <MonoPill label={sizesPill(product, t)} />}
          {category ? <Text style={styles.category}>{category}</Text> : null}
          <Text style={[styles.name, compact && styles.nameCompact]}>{product.name}</Text>
          <Price size={compact ? 17 : 22}>{formatCents(product.priceCents)}</Price>
          {dots.length > 0 && !compact ? (
            <View style={styles.dots}>
              {dots.map((c) => (
                <Swatch key={c.key} color={c} />
              ))}
            </View>
          ) : null}
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 20, gap: 6, flexGrow: 1 },
  bodyCompact: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 14, gap: 4, flexGrow: 1 },
  name: { fontFamily: fonts.condensed, fontSize: 24, lineHeight: 26, textTransform: 'uppercase', color: colors.ink },
  nameCompact: { fontSize: 17, lineHeight: 19 },
  category: { fontFamily: fonts.monoMedium, fontSize: 10, lineHeight: 14, letterSpacing: tracking(10, 0.12), textTransform: 'uppercase', color: colors.muted },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 'auto', paddingTop: 8 },
});
