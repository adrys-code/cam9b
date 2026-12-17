import { modelsOf, sizesOf, type ShopProduct } from '../../supabase/functions/_shared/shopCatalogue';

// The catalogue's cards are `ShopCard`; the admin's product list still says the sizes this way.

/** "XS–XL · home i dona", "XS–XL", "mida única". */
export function sizesPill(p: ShopProduct, t: (k: string) => string): string {
  const sizes = sizesOf(p);
  if (sizes.length === 0) return t('shop.catalogue.oneSize');
  const range = sizes.length === 1 ? sizes[0] : `${sizes[0]}–${sizes[sizes.length - 1]}`;
  const models = modelsOf(p).map((m) => m.toLowerCase());
  if (models.length < 2) return range;
  return `${range} · ${models.slice(0, -1).join(', ')} ${t('shop.catalogue.and')} ${models[models.length - 1]}`;
}
