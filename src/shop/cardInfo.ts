import { allColors, modelsOf, sizesOf, type CartItem, type ShopProduct } from '../../supabase/functions/_shared/shopCatalogue';
import type { CartLine } from './api';

// What a compact catalogue card says and does (/botiga). Pure.

/** A product with models, colours or sizes is chosen on its page («Triar»); one without is added straight away. */
export const hasOptions = (p: ShopProduct): boolean => modelsOf(p).length > 0 || allColors(p).length > 0 || sizesOf(p).length > 0;

/** The card's hint of the variants: «3 colors · XS–XL», «M», «2 models»; '' with none. */
export function variantHint(p: ShopProduct, t: (k: string, o: { count: number }) => string): string {
  const parts: string[] = [];
  const colors = allColors(p).length;
  if (colors > 1) parts.push(t('shop.catalogue.colors', { count: colors }));
  const sizes = sizesOf(p);
  if (sizes.length > 0) parts.push(sizes.length === 1 ? sizes[0] : `${sizes[0]}–${sizes[sizes.length - 1]}`);
  const models = modelsOf(p).length;
  if (parts.length === 0 && models > 1) parts.push(t('shop.catalogue.models', { count: models }));
  return parts.join(' · ');
}

/** The cart line of a product without options (no model, colour or size), or null. */
export function simpleLine(lines: CartLine[] | null, productId: string): CartLine | null {
  return (lines ?? []).find((l) => l.productId === productId && l.model === '' && l.color === '' && l.size === '') ?? null;
}

/** A cart line's key: its product and variant. */
export const lineKey = (l: Pick<CartItem, 'productId' | 'model' | 'color' | 'size'>): string => `${l.productId}|${l.model}|${l.color}|${l.size}`;
