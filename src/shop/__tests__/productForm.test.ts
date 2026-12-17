import { emptyDraft, draftFromProduct, draftToProduct, splitList, slugify } from '../productForm';
import type { ShopProduct } from '../api';

const polar: ShopProduct = {
  id: 'p1',
  slug: 'polar',
  name: 'Polar CAM 9B',
  description: 'Polar.',
  priceCents: 3500,
  active: true,
  sort: 10,
  options: {
    models: [{ name: 'Home', colors: ['verd', 'gris'] }, { name: 'Dona', colors: ['gris'] }],
    colors: [
      { key: 'verd', name: 'Verd bosc', hex: '#2F4A3A', panel: '#1B1B1B' },
      { key: 'gris', name: 'Gris marí', hex: '#3A4250' },
    ],
    sizes: ['XS', 'S', 'M'],
  },
  photos: [{ path: '/productes/producte_polar_1.jpg', color: 'gris' }],
  specs: [['Base', 'Projob 2325/2326']],
  categoryId: 'c-roba',
};

describe('splitList', () => {
  it('splits on commas, trims and drops empties and repeats', () => {
    expect(splitList(' XS, S ,,M, S ')).toEqual(['XS', 'S', 'M']);
    expect(splitList('  ')).toEqual([]);
  });
});

describe('slugify', () => {
  it('makes a URL-safe slug from a name', () => {
    expect(slugify('Samarreta Rocobloc · Edició 2027!')).toBe('samarreta-rocobloc-edicio-2027');
  });
});

describe('product drafts', () => {
  it('round-trips a product through the form', () => {
    const d = draftFromProduct(polar);
    expect(d.price).toBe('35,00');
    expect(d.models).toBe('Home, Dona');
    expect(d.sizes).toBe('XS, S, M');
    expect(d.specs).toBe('Base: Projob 2325/2326');
    expect(d.colors[0]).toEqual({ key: 'verd', name: 'Verd bosc', hex: '#2F4A3A', panel: '#1B1B1B', models: ['Home'] });
    expect(d.colors[1].models).toEqual(['Home', 'Dona']);
    const r = draftToProduct(d);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.product).toEqual({ ...polar });
  });

  it('keeps the category, or none («Sense categoria»)', () => {
    expect(draftFromProduct(polar).categoryId).toBe('c-roba');
    expect(draftFromProduct({ ...polar, categoryId: undefined }).categoryId).toBeNull();
    const r = draftToProduct({ ...draftFromProduct(polar), categoryId: null });
    expect(r.ok && r.product.categoryId).toBeNull();
  });

  it('a new product starts hidden-free, one size, no colours', () => {
    const d = emptyDraft(90);
    expect(d).toMatchObject({ name: '', slug: '', price: '', active: true, sort: '90', colors: [], photos: [], categoryId: null });
  });

  it('builds options: colours get keys from their names; no models/sizes/colours means none', () => {
    const d = { ...emptyDraft(10), name: 'Tassa', price: '10', colors: [{ key: '', name: 'Blanc', hex: '#FFFFFF', models: [] }, { key: '', name: 'Negre', hex: '#111111', models: [] }] };
    const r = draftToProduct(d);
    expect(r.ok && r.product.options).toEqual({ colors: [{ key: 'blanc', name: 'Blanc', hex: '#FFFFFF' }, { key: 'negre', name: 'Negre', hex: '#111111' }] });
    expect(r.ok && r.product.slug).toBe('tassa');
    expect(r.ok && r.product.priceCents).toBe(1000);
  });

  it('reports the first problem', () => {
    expect(draftToProduct({ ...emptyDraft(1), price: '5' })).toEqual({ ok: false, error: 'shop.admin.errors.name' });
    expect(draftToProduct({ ...emptyDraft(1), name: 'X', price: 'abc' })).toEqual({ ok: false, error: 'shop.admin.errors.price' });
    expect(draftToProduct({ ...emptyDraft(1), name: 'X', price: '0' })).toEqual({ ok: false, error: 'shop.admin.errors.price' });
    expect(draftToProduct({ ...emptyDraft(1), name: 'X', slug: 'Bad Slug', price: '5' })).toEqual({ ok: false, error: 'shop.admin.errors.slug' });
    expect(
      draftToProduct({ ...emptyDraft(1), name: 'X', price: '5', colors: [{ key: '', name: 'Vermell', hex: 'red', models: [] }] }),
    ).toEqual({ ok: false, error: 'shop.admin.errors.color' });
  });

  it('ignores spec lines without a label and drops photo colours that no longer exist', () => {
    const d = { ...draftFromProduct(polar), specs: 'Base: X\nnonsense\n Material :  Polar ', colors: [] };
    const r = draftToProduct(d);
    expect(r.ok && r.product.specs).toEqual([['Base', 'X'], ['Material', 'Polar']]);
    expect(r.ok && r.product.photos).toEqual([{ path: '/productes/producte_polar_1.jpg', color: null }]);
  });
});
