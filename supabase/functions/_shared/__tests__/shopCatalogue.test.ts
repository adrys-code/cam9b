import {
  allColors,
  colorsFor,
  defaultChoice,
  euros,
  modelsOf,
  orderRef,
  parseOptions,
  photosFor,
  priceCart,
  productFromRow,
  variantLabel,
  variantProblem,
  type ShopProduct,
} from '../shopCatalogue';

const SIZES = ['XS', 'S', 'M', 'L', 'XL'];

const POLAR: ShopProduct = productFromRow({
  id: 'p-polar',
  slug: 'polar',
  name: 'Polar CAM 9B',
  description: 'Micropolar',
  price_cents: 3500,
  active: true,
  sort: 10,
  options: {
    models: [
      { name: 'Home', colors: ['forest', 'navy', 'black', 'red', 'sky'] },
      { name: 'Dona', colors: ['navy', 'black', 'red'] },
    ],
    colors: [
      { key: 'forest', name: 'Verd bosc', hex: '#2F4A35', panel: '#1B1B1B' },
      { key: 'navy', name: 'Gris marí', hex: '#3A4452', panel: '#1B1B1B' },
      { key: 'black', name: 'Negre', hex: '#1B1B1B' },
      { key: 'red', name: 'Vermell', hex: '#C8262E' },
      { key: 'sky', name: 'Blau cel', hex: '#7FB5DE' },
    ],
    sizes: SIZES,
  },
  photos: [
    { path: '/productes/producte_polar_3.jpg', color: 'navy' },
    { path: '/productes/producte_polar.jpg', color: 'navy' },
  ],
  specs: [['Teixit', 'Micropolar'], ['broken']],
});

const TEE: ShopProduct = productFromRow({
  id: 'p-tee',
  slug: 'samarreta-rocobloc',
  name: 'Samarreta Rocobloc',
  description: null,
  price_cents: 1500,
  active: true,
  sort: 20,
  options: { colors: [{ key: 'red', name: 'Vermell', hex: '#C8262E' }, { key: 'black', name: 'Negre', hex: '#1B1B1B' }], sizes: SIZES },
  photos: [
    { path: '/botiga/t1.jpg', color: 'red' },
    { path: '/botiga/t5.jpg', color: 'black' },
  ],
  specs: [],
});

const BUF: ShopProduct = productFromRow({
  id: 'p-buf',
  slug: 'buf-rocobloc',
  name: 'Buf Rocobloc',
  description: '',
  price_cents: 800,
  active: true,
  sort: 30,
  options: {},
  photos: [{ path: '/botiga/buf.jpg', color: null }],
  specs: [],
});

describe('product options', () => {
  it('reads the stored variants and drops anything malformed', () => {
    expect(parseOptions({ models: [{ name: '' }, 3], colors: [{ key: 'x' }], sizes: ['M', '', 4] })).toEqual({ sizes: ['M'] });
    expect(parseOptions(null)).toEqual({});
    expect(POLAR.specs).toEqual([['Teixit', 'Micropolar']]);
    expect(TEE.description).toBe('');
  });

  it('gives each model its own colours', () => {
    expect(modelsOf(POLAR)).toEqual(['Home', 'Dona']);
    expect(colorsFor(POLAR, 'Dona').map((c) => c.name)).toEqual(['Gris marí', 'Negre', 'Vermell']);
    expect(colorsFor(POLAR, 'Home')).toHaveLength(5);
    expect(colorsFor(TEE, '').map((c) => c.key)).toEqual(['red', 'black']);
    expect(allColors(POLAR)).toHaveLength(5);
    expect(colorsFor(BUF, '')).toEqual([]);
  });

  it('starts on the first model and a colour with photos', () => {
    expect(defaultChoice(POLAR)).toEqual({ model: 'Home', color: 'navy', size: '' });
    expect(defaultChoice(TEE)).toEqual({ model: '', color: 'red', size: '' });
    expect(defaultChoice(BUF)).toEqual({ model: '', color: '', size: '' });
  });

  it('shows a colour its own photos, or a sample colour instead', () => {
    expect(photosFor(TEE, 'black').photos.map((p) => p.path)).toEqual(['/botiga/t5.jpg']);
    expect(photosFor(POLAR, 'navy')).toMatchObject({ sample: null });
    const red = photosFor(POLAR, 'red');
    expect(red.sample).toBe('navy');
    expect(red.photos).toHaveLength(2);
    expect(photosFor(BUF, '').photos.map((p) => p.path)).toEqual(['/botiga/buf.jpg']);
  });
});

describe('variants', () => {
  it("accepts only the product's own model, colour and size", () => {
    expect(variantProblem(POLAR, { model: 'Dona', color: 'navy', size: 'M', quantity: 1 })).toBeNull();
    expect(variantProblem(POLAR, { model: 'Dona', color: 'sky', size: 'M', quantity: 1 })).toBe('color');
    expect(variantProblem(POLAR, { model: 'Nen', color: 'navy', size: 'M', quantity: 1 })).toBe('model');
    expect(variantProblem(POLAR, { model: 'Home', color: 'navy', size: '', quantity: 1 })).toBe('size');
    expect(variantProblem(POLAR, { model: 'Home', color: 'navy', size: 'XXL', quantity: 1 })).toBe('size');
    expect(variantProblem(BUF, { model: '', color: '', size: '', quantity: 21 })).toBe('quantity');
    expect(variantProblem(BUF, { model: '', color: '', size: 'M', quantity: 1 })).toBe('size');
    expect(variantProblem(BUF, { model: '', color: '', size: '', quantity: 2 })).toBeNull();
  });

  it('labels a variant and an order', () => {
    expect(variantLabel({ model: 'Home', colorName: 'Gris marí', size: 'M' })).toBe('Home · Gris marí · M');
    expect(variantLabel({ model: '', colorName: '', size: '' })).toBe('');
    expect(orderRef(7)).toBe('B-0007');
    expect(orderRef(12345)).toBe('B-12345');
    expect(euros(5100)).toBe('51,00 €');
    expect(euros(123456)).toBe('1.234,56 €');
  });
});

describe('priceCart', () => {
  const catalogue = [POLAR, TEE, BUF];

  it('prices the cart with the catalogue, never the app', () => {
    const r = priceCart(catalogue, [
      { productId: 'p-polar', model: 'Home', color: 'red', size: 'M', quantity: 1 },
      { productId: 'p-buf', model: '', color: '', size: '', quantity: 2 },
    ]);
    expect(r).toEqual({
      ok: true,
      totalCents: 5100,
      lines: [
        { product_id: 'p-polar', product_name: 'Polar CAM 9B', model: 'Home', color: 'red', color_name: 'Vermell', size: 'M', photo: '/productes/producte_polar_3.jpg', quantity: 1, unit_price_cents: 3500 },
        { product_id: 'p-buf', product_name: 'Buf Rocobloc', model: '', color: '', color_name: '', size: '', photo: '/botiga/buf.jpg', quantity: 2, unit_price_cents: 800 },
      ],
    });
  });

  it('refuses an empty cart, a product that is gone or hidden, and a variant that no longer exists', () => {
    expect(priceCart(catalogue, [])).toEqual({ ok: false, error: 'empty' });
    expect(priceCart(catalogue, [{ productId: 'p-gone', model: '', color: '', size: '', quantity: 1 }])).toEqual({ ok: false, error: 'unavailable' });
    expect(priceCart([{ ...BUF, active: false }], [{ productId: 'p-buf', model: '', color: '', size: '', quantity: 1 }])).toEqual({ ok: false, error: 'unavailable' });
    expect(priceCart(catalogue, [{ productId: 'p-tee', model: '', color: 'white', size: 'M', quantity: 1 }])).toEqual({ ok: false, error: 'invalid' });
  });
});
