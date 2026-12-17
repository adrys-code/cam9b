import { categoryName, catalogueView, moveCategory, type ShopCategory } from '../categories';

import type { ShopProduct } from '../../../supabase/functions/_shared/shopCatalogue';

const cat = (id: string, slug: string, name: string, sort: number, nameEs: string | null = null): ShopCategory => ({ id, slug, name, nameEs, sort });
const roba = cat('c-roba', 'roba', 'Roba', 10, 'Ropa');
const muntanya = cat('c-mun', 'muntanya', 'Muntanya i escalada', 20, 'Montaña y escalada');
const casa = cat('c-casa', 'casa', 'Per a casa', 40);
const buits = cat('c-buit', 'buits', 'Buits', 30);

const product = (slug: string, categoryId: string | null, active = true): ShopProduct => ({
  id: `p-${slug}`,
  slug,
  name: slug,
  description: '',
  priceCents: 1000,
  active,
  sort: 0,
  options: {},
  photos: [],
  specs: [],
  categoryId,
});

const products = [
  product('polar', 'c-roba'),
  product('samarreta', 'c-roba'),
  product('dessuadora', 'c-roba', false),
  product('mosqueto', 'c-mun'),
  product('tassa', 'c-casa'),
  product('sense', null),
  product('amagat', 'c-buit', false),
];

describe('categoryName', () => {
  it('uses the Spanish name in Spanish, else the Catalan one', () => {
    expect(categoryName(roba, 'es')).toBe('Ropa');
    expect(categoryName(roba, 'ca')).toBe('Roba');
    expect(categoryName(casa, 'es')).toBe('Per a casa');
    expect(categoryName({ ...casa, nameEs: '  ' }, 'es')).toBe('Per a casa');
  });
});

describe('catalogueView', () => {
  const cats = [casa, roba, buits, muntanya];

  it('lists only the products on sale, all of them under «Tot»', () => {
    const v = catalogueView(products, cats, undefined);
    expect(v.selected).toBeNull();
    expect(v.total).toBe(5);
    expect(v.products.map((p) => p.slug)).toEqual(['polar', 'samarreta', 'mosqueto', 'tassa', 'sense']);
  });

  it('gives each category with products on sale a chip with its count, in order', () => {
    const v = catalogueView(products, cats, undefined);
    expect(v.chips.map((c) => [c.category.slug, c.count])).toEqual([
      ['roba', 2],
      ['muntanya', 1],
      ['casa', 1],
    ]);
  });

  it('filters by the selected slug', () => {
    const v = catalogueView(products, cats, 'roba');
    expect(v.selected?.slug).toBe('roba');
    expect(v.products.map((p) => p.slug)).toEqual(['polar', 'samarreta']);
    expect(v.total).toBe(5);
  });

  it('falls back to «Tot» for an unknown slug or a category with nothing on sale', () => {
    expect(catalogueView(products, cats, 'pirata').selected).toBeNull();
    expect(catalogueView(products, cats, 'buits').products).toHaveLength(5);
  });

  it('labels each product with its category name (none for products without one)', () => {
    const v = catalogueView(products, cats, undefined);
    expect(v.categoryOf(v.products[0])?.slug).toBe('roba');
    expect(v.categoryOf(v.products[4])).toBeNull();
  });
});

describe('moveCategory', () => {
  it('swaps the sort with the neighbour', () => {
    const list = [roba, muntanya, casa];
    expect(moveCategory(list, 'c-mun', -1)).toEqual([
      { id: 'c-mun', sort: 10 },
      { id: 'c-roba', sort: 20 },
    ]);
    expect(moveCategory(list, 'c-mun', 1)).toEqual([
      { id: 'c-mun', sort: 40 },
      { id: 'c-casa', sort: 20 },
    ]);
  });

  it('does nothing at the ends', () => {
    expect(moveCategory([roba, muntanya], 'c-roba', -1)).toEqual([]);
    expect(moveCategory([roba, muntanya], 'c-mun', 1)).toEqual([]);
  });

  it('spreads equal sorts so the swap still moves it', () => {
    const list = [cat('a', 'a', 'A', 0), cat('b', 'b', 'B', 0), cat('c', 'c', 'C', 0)];
    expect(moveCategory(list, 'b', -1)).toEqual([
      { id: 'a', sort: 20 },
      { id: 'b', sort: 10 },
      { id: 'c', sort: 30 },
    ]);
  });
});
