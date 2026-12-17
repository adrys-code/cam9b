import { initI18n } from '@/i18n';
import i18next from 'i18next';

import { hasOptions, lineKey, simpleLine, variantHint } from '../cardInfo';

import type { ShopProduct } from '../../../supabase/functions/_shared/shopCatalogue';
import type { CartLine } from '../api';

const base: ShopProduct = { id: 'p1', slug: 'buf', name: 'Buf', description: '', priceCents: 800, active: true, sort: 0, options: {}, photos: [], specs: [] };
const polar: ShopProduct = {
  ...base,
  id: 'p2',
  slug: 'polar',
  options: {
    models: [{ name: 'Home' }, { name: 'Dona', colors: ['a'] }],
    colors: [
      { key: 'a', name: 'Verd', hex: '#000' },
      { key: 'b', name: 'Gris', hex: '#111' },
      { key: 'c', name: 'Negre', hex: '#222' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
  },
};
const line = (over: Partial<CartLine>): CartLine => ({ productId: 'p1', model: '', color: '', size: '', quantity: 1, product: base, ...over });

beforeAll(() => initI18n('ca'));
const t = (k: string, o: { count: number }) => i18next.t(k, o);

describe('shop card info', () => {
  it('a product has options when it has models, colours or sizes', () => {
    expect(hasOptions(base)).toBe(false);
    expect(hasOptions(polar)).toBe(true);
    expect(hasOptions({ ...base, options: { colors: [{ key: 'w', name: 'Blanc', hex: '#fff' }] } })).toBe(true);
    expect(hasOptions({ ...base, options: { sizes: ['M'] } })).toBe(true);
    expect(hasOptions({ ...base, options: { models: [], colors: [], sizes: [] } })).toBe(false);
  });

  it('hints the variants in a few words: «3 colors · XS–XL»', () => {
    expect(variantHint(polar, t)).toBe('3 colors · XS–XL');
    expect(variantHint({ ...base, options: { sizes: ['M'] } }, t)).toBe('M');
    expect(variantHint({ ...base, options: { colors: [{ key: 'w', name: 'Blanc', hex: '#fff' }, { key: 'n', name: 'Negre', hex: '#000' }] } }, t)).toBe('2 colors');
    expect(variantHint({ ...base, options: { models: [{ name: 'Home' }, { name: 'Dona' }] } }, t)).toBe('2 models');
    expect(variantHint(base, t)).toBe('');
  });

  it('finds the cart line of a product without options', () => {
    const lines = [line({ productId: 'p2', model: 'Home', color: 'a', size: 'M', product: polar }), line({ quantity: 3 })];
    expect(simpleLine(lines, 'p1')?.quantity).toBe(3);
    expect(simpleLine(lines, 'p2')).toBeNull();
    expect(simpleLine(null, 'p1')).toBeNull();
  });

  it('keys a line by its product and variant', () => {
    expect(lineKey(line({ productId: 'p2', model: 'Home', color: 'a', size: 'M' }))).toBe('p2|Home|a|M');
  });
});
