import { Text } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import CartScreen from '@/app/botiga/carret';
import ShopScreen from '@/app/botiga';
import ProductScreen from '@/app/botiga/[slug]';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { addToCart, getProduct, getShopHandlingFee, listCart, listCategories, listProducts, removeFromCart, setCartQuantity, type CartLine } from '@/shop/api';
import type { ShopCategory } from '@/shop/categories';
import { CartDrawerHost } from '@/shop/CartDrawer';
import { CartProvider, useCart } from '@/shop/CartProvider';

import type { CartItem, ShopProduct } from '../../../supabase/functions/_shared/shopCatalogue';

// The Botiga laid out like /material: sidebar, compact cards, «La teva comanda»; product and cart pages to match.

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn(), hasRole: jest.requireActual('@/auth/AuthProvider').hasRole }));
jest.mock('@/shop/pay', () => ({ payCart: jest.fn() }));
let mockWidth = 1440;
jest.mock('@/public/useWide', () => ({
  useViewportWidth: () => mockWidth,
  useWide: (bp = 768) => mockWidth >= bp,
  useHydrated: () => true,
}));
const mockParams: Record<string, string> = {};
const mockPush = jest.fn();
const mockSetParams = jest.fn();
jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  const { cloneElement, isValidElement } = require('react');
  return {
    router: { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), setParams: (...a: unknown[]) => mockSetParams(...a) },
    useRouter: () => ({ push: mockPush, replace: jest.fn() }),
    usePathname: () => '/botiga',
    useLocalSearchParams: () => mockParams,
    // A link's address is its hint, so tests can see where it goes.
    Link: ({ href, children, asChild, ...rest }: { href: string; children: React.ReactNode; asChild?: boolean }) =>
      asChild && isValidElement(children) ? cloneElement(children as React.ReactElement<{ accessibilityHint?: string }>, { accessibilityHint: href }) : <Text {...rest} accessibilityHint={href}>{children}</Text>,
  };
});

const roba: ShopCategory = { id: 'c-roba', slug: 'roba', name: 'Roba', nameEs: 'Ropa', sort: 10 };
const muntanya: ShopCategory = { id: 'c-mun', slug: 'muntanya', name: 'Muntanya i escalada', nameEs: 'Montaña y escalada', sort: 20 };

const polar: ShopProduct = {
  id: 'p-polar',
  slug: 'polar',
  name: 'Polar CAM 9B',
  description: 'Polar del club.',
  priceCents: 3500,
  active: true,
  sort: 10,
  categoryId: 'c-roba',
  options: {
    models: [{ name: 'Home', colors: ['gris', 'verd'] }],
    colors: [
      { key: 'gris', name: 'Gris marí', hex: '#3A4250' },
      { key: 'verd', name: 'Verd bosc', hex: '#2E4A3A' },
    ],
    sizes: ['S', 'M', 'L'],
  },
  photos: [{ path: '/productes/producte_polar_2.jpg', color: 'gris' }],
  specs: [['Material', '100% polièster']],
};
const buf: ShopProduct = { ...polar, id: 'p-buf', slug: 'buf', name: 'Buf Rocobloc', priceCents: 800, categoryId: 'c-mun', options: {}, photos: [], specs: [] };
const extra = (i: number): ShopProduct => ({ ...buf, id: `p-x${i}`, slug: `x${i}`, name: `Producte ${i}`, sort: 20 + i });
// Ten on sale: two pages of eight at 1440 (four cards a row).
const catalogue = [polar, buf, ...Array.from({ length: 8 }, (_, i) => extra(i + 1))];

// The cart behind the mocked api: adding, changing and removing really change what listCart gives.
let cart: CartLine[] = [];
const same = (a: CartItem, b: CartItem) => a.productId === b.productId && a.model === b.model && a.color === b.color && a.size === b.size;
const productOf = (id: string) => catalogue.find((p) => p.id === id) ?? null;

function signedIn(role: 'anon' | 'user') {
  (useAuth as jest.Mock).mockReturnValue(
    role === 'anon' ? { role, session: null, profile: null } : { role, session: { user: { id: 'u1', email: 'anna@example.com' } }, profile: { id: 'u1', full_name: 'Anna Soci', role } },
  );
}

const withCart = (ui: React.ReactElement) => (
  <CartProvider>
    {ui}
    <CartDrawerHost />
  </CartProvider>
);

const panel = () => screen.getByTestId('order-panel');
const card = (slug: string) => screen.getByTestId(`shop-card-${slug}`);

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  for (const k of Object.keys(mockParams)) delete mockParams[k];
  mockWidth = 1440;
  cart = [];
  signedIn('user');
  (listProducts as jest.Mock).mockResolvedValue(catalogue);
  (listCategories as jest.Mock).mockResolvedValue([roba, muntanya]);
  (getProduct as jest.Mock).mockResolvedValue(polar);
  (listCart as jest.Mock).mockImplementation(async () => cart.map((l) => ({ ...l })));
  (getShopHandlingFee as jest.Mock).mockResolvedValue(0);
  (addToCart as jest.Mock).mockImplementation(async (item: CartItem) => {
    const l = cart.find((x) => same(x, item));
    if (l) l.quantity += item.quantity;
    else cart.push({ ...item, product: productOf(item.productId) });
  });
  (setCartQuantity as jest.Mock).mockImplementation(async (item: CartItem, quantity: number) => {
    const l = cart.find((x) => same(x, item));
    if (l) l.quantity = quantity;
  });
  (removeFromCart as jest.Mock).mockImplementation(async (item: CartItem) => {
    cart = cart.filter((x) => !same(x, item));
  });
});

describe('listing', () => {
  it('has the shop header, the page tabs, the sidebar and «La teva comanda»', async () => {
    await render(withCart(<ShopScreen />));
    expect(screen.getByTestId('section:botiga/capcalera')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Productes' }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByRole('tab', { name: 'Carret' })).toBeTruthy();
    // Orders live in the profile («Comandes» tab), not among the shop's tabs.
    expect(screen.queryByRole('tab', { name: 'Comandes' })).toBeNull();
    expect(await screen.findByRole('radio', { name: 'Tot, 10 productes' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Roba, 1 producte' })).toBeTruthy();
    expect(screen.getByLabelText('Cerca')).toBeTruthy();
    expect(within(panel()).getByText('La teva comanda')).toBeTruthy();
    expect(within(panel()).getByText('Encara no hi ha res.')).toBeTruthy();
  });

  it('shows compact cards: photo and name open the product, category under «Tot», the variants in a few words', async () => {
    await render(withCart(<ShopScreen />));
    const polarCard = await screen.findByTestId('shop-card-polar');
    expect(within(polarCard).getByLabelText('Polar CAM 9B, 35,00 €').props.accessibilityHint).toBe('/botiga/polar');
    expect(within(polarCard).getByText('Roba')).toBeTruthy();
    expect(within(polarCard).getByText('2 colors · S–L')).toBeTruthy();
    // With options: «Triar» opens the product page.
    expect(within(polarCard).getByRole('link', { name: 'Triar Polar CAM 9B' }).props.accessibilityHint).toBe('/botiga/polar');
    expect(within(card('buf')).getByRole('button', { name: 'Afegir Buf Rocobloc' })).toBeTruthy();
  });

  it('a category from ?cat= drops the labels on the cards', async () => {
    mockParams.cat = 'roba';
    await render(withCart(<ShopScreen />));
    expect(await screen.findByTestId('shop-card-polar')).toBeTruthy();
    expect(screen.queryByTestId('shop-card-buf')).toBeNull();
    expect(within(card('polar')).queryByText('Roba')).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'Tot, 10 productes' }));
    expect(mockSetParams).toHaveBeenLastCalledWith({ cat: undefined });
  });

  it('pages eight cards at a time, and a search starts again at page 1', async () => {
    await render(withCart(<ShopScreen />));
    await screen.findByTestId('shop-card-polar');
    expect(screen.getAllByTestId(/^shop-card-/)).toHaveLength(8);
    expect(within(screen.getByLabelText('Pàgines')).getByText('1 / 2')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Següent ›' }));
    expect(screen.getAllByTestId(/^shop-card-/)).toHaveLength(2);
    expect(screen.getAllByTestId('shop-card-filler', { includeHiddenElements: true })).toHaveLength(6);
    await fireEvent.changeText(screen.getByLabelText('Cerca'), 'buf');
    expect(screen.getAllByTestId(/^shop-card-/)).toHaveLength(1);
    expect(within(screen.getByLabelText('Pàgines')).getByText('1 / 1')).toBeTruthy();
  });

  it('the bin in «La teva comanda» removes the whole line at once', async () => {
    await render(withCart(<ShopScreen />));
    await fireEvent.press(await screen.findByRole('button', { name: 'Afegir Buf Rocobloc' }));
    await fireEvent.press(within(card('buf')).getByRole('button', { name: 'Afegeix-ne un: Buf Rocobloc' }));
    expect(await within(panel()).findByText('2 × 8,00 €')).toBeTruthy();
    await fireEvent.press(within(panel()).getByRole('button', { name: 'Elimina Buf Rocobloc' }));
    expect(removeFromCart).toHaveBeenCalledWith(expect.objectContaining({ productId: 'p-buf' }));
    expect(await within(panel()).findByText('Encara no hi ha res.')).toBeTruthy();
  });

  it('«Afegir» puts it in «La teva comanda» without opening the drawer; then − N + and «Treure»', async () => {
    await render(withCart(<ShopScreen />));
    await fireEvent.press(await screen.findByRole('button', { name: 'Afegir Buf Rocobloc' }));
    expect(addToCart).toHaveBeenCalledWith({ productId: 'p-buf', model: '', color: '', size: '', quantity: 1 });
    expect(await within(panel()).findByText('Buf Rocobloc')).toBeTruthy();
    expect(within(panel()).getByText('1 × 8,00 €')).toBeTruthy();
    expect(within(panel()).getByRole('button', { name: 'Comprar · 8,00 €' })).toBeTruthy();
    expect(screen.queryByTestId('cart-drawer')).toBeNull();

    await fireEvent.press(within(card('buf')).getByRole('button', { name: 'Afegeix-ne un: Buf Rocobloc' }));
    expect(setCartQuantity).toHaveBeenCalledWith(expect.objectContaining({ productId: 'p-buf' }), 2);
    expect(await within(panel()).findByText('2 × 8,00 €')).toBeTruthy();
    expect(within(panel()).getByRole('button', { name: 'Comprar · 16,00 €' })).toBeTruthy();

    await fireEvent.press(within(card('buf')).getByRole('button', { name: 'Treure Buf Rocobloc' }));
    expect(removeFromCart).toHaveBeenCalledWith(expect.objectContaining({ productId: 'p-buf' }));
    expect(await within(card('buf')).findByRole('button', { name: 'Afegir Buf Rocobloc' })).toBeTruthy();
    expect(within(panel()).getByText('Encara no hi ha res.')).toBeTruthy();
  });

  it('holds the card\'s buttons while a change is on its way', async () => {
    cart = [{ productId: 'p-buf', model: '', color: '', size: '', quantity: 1, product: buf }];
    let finish: () => void = () => {};
    (setCartQuantity as jest.Mock).mockImplementationOnce(() => new Promise<void>((r) => (finish = r)));
    await render(withCart(<ShopScreen />));
    const more = await within(await screen.findByTestId('shop-card-buf')).findByRole('button', { name: 'Afegeix-ne un: Buf Rocobloc' });
    // Not awaited: the change is still on its way.
    void fireEvent.press(more);
    await waitFor(() => expect(within(card('buf')).getByRole('button', { name: 'Afegeix-ne un: Buf Rocobloc' })).toBeDisabled());
    await act(async () => finish());
    await waitFor(() => expect(within(card('buf')).getByRole('button', { name: 'Afegeix-ne un: Buf Rocobloc' })).toBeEnabled());
  });

  it('the panel\'s − at one takes the line out, and «Comprar» goes to the cart page', async () => {
    cart = [{ productId: 'p-buf', model: '', color: '', size: '', quantity: 1, product: buf }];
    await render(withCart(<ShopScreen />));
    await fireEvent.press(await within(panel()).findByRole('button', { name: 'Comprar · 8,00 €' }));
    expect(mockPush).toHaveBeenCalledWith('/botiga/carret');
    await fireEvent.press(within(panel()).getByRole('button', { name: 'Treu-ne un: Buf Rocobloc' }));
    expect(removeFromCart).toHaveBeenCalled();
  });

  it('visitors are asked to sign in instead of adding', async () => {
    signedIn('anon');
    await render(withCart(<ShopScreen />));
    await fireEvent.press(await screen.findByRole('button', { name: 'Afegir Buf Rocobloc' }));
    expect(await screen.findByTestId('login-gate')).toBeTruthy();
    expect(addToCart).not.toHaveBeenCalled();
  });

  it('on phones: chips on top and a bottom bar with the count, the total and «Comprar»', async () => {
    mockWidth = 390;
    cart = [{ productId: 'p-buf', model: '', color: '', size: '', quantity: 2, product: buf }];
    await render(withCart(<ShopScreen />));
    expect(await screen.findByTestId('category-chips')).toBeTruthy();
    expect(screen.queryByTestId('order-panel')).toBeNull();
    const bar = await screen.findByTestId('order-bar');
    expect(within(bar).getByText('2 articles · 16,00 €')).toBeTruthy();
    await fireEvent.press(within(bar).getByRole('button', { name: 'Comprar' }));
    expect(mockPush).toHaveBeenCalledWith('/botiga/carret');
  });
});

describe('handling fee («Despeses de gestió»)', () => {
  beforeEach(() => (getShopHandlingFee as jest.Mock).mockResolvedValue(500));

  it('«La teva comanda» shows it as a row and adds it to the total and to «Comprar»', async () => {
    cart = [{ productId: 'p-buf', model: '', color: '', size: '', quantity: 1, product: buf }];
    await render(withCart(<ShopScreen />));
    expect(await within(panel()).findByRole('button', { name: 'Comprar · 13,00 €' })).toBeTruthy();
    const row = within(panel()).getByTestId('order-panel-handling');
    expect(within(row).getByText('Despeses de gestió')).toBeTruthy();
    expect(within(row).getByText('5,00 €')).toBeTruthy();
    expect(within(panel()).getByText('13,00 €')).toBeTruthy();
  });

  it('the phones\' bottom bar counts it in the total', async () => {
    mockWidth = 390;
    cart = [{ productId: 'p-buf', model: '', color: '', size: '', quantity: 2, product: buf }];
    await render(withCart(<ShopScreen />));
    expect(await within(await screen.findByTestId('order-bar')).findByText('2 articles · 21,00 €')).toBeTruthy();
  });

  it('the cart page shows it next to «Recollida», and «Pagar» charges it', async () => {
    cart = [
      { productId: 'p-polar', model: 'Home', color: 'gris', size: 'M', quantity: 2, product: polar },
      { productId: 'p-buf', model: '', color: '', size: '', quantity: 1, product: buf },
    ];
    await render(withCart(<CartScreen />));
    await waitFor(() => expect(screen.getByTestId('cart-pay').props.accessibilityLabel).toBe('Pagar · 83,00 €'));
    const sum = screen.getByTestId('cart-summary');
    const row = within(sum).getByTestId('cart-summary-handling');
    expect(within(row).getByText('Despeses de gestió')).toBeTruthy();
    expect(within(row).getByText('5,00 €')).toBeTruthy();
    expect(within(sum).getByText('83,00 €')).toBeTruthy();
  });

  it('the header drawer\'s total includes it', async () => {
    cart = [{ productId: 'p-buf', model: '', color: '', size: '', quantity: 1, product: buf }];
    function Opener() {
      const { openDrawer } = useCart();
      return <Text onPress={openDrawer}>open-drawer</Text>;
    }
    await render(withCart(<Opener />));
    await fireEvent.press(screen.getByText('open-drawer'));
    const drawer = await screen.findByTestId('cart-drawer');
    expect(await within(drawer).findByText('13,00 €')).toBeTruthy();
    expect(within(drawer).getByText('Despeses de gestió')).toBeTruthy();
  });

  it('an empty cart shows no fee and a 0 total', async () => {
    await render(withCart(<ShopScreen />));
    expect(await within(panel()).findByText('Encara no hi ha res.')).toBeTruthy();
    await waitFor(() => expect(getShopHandlingFee).toHaveBeenCalled());
    expect(within(panel()).queryByText('Despeses de gestió')).toBeNull();
    expect(within(panel()).getByText('0,00 €')).toBeTruthy();
  });

  it('with no fee set there is no row', async () => {
    (getShopHandlingFee as jest.Mock).mockResolvedValue(0);
    cart = [{ productId: 'p-buf', model: '', color: '', size: '', quantity: 1, product: buf }];
    await render(withCart(<CartScreen />));
    await waitFor(() => expect(screen.getByTestId('cart-pay').props.accessibilityLabel).toBe('Pagar · 8,00 €'));
    expect(screen.queryByText('Despeses de gestió')).toBeNull();
  });
});

describe('product page', () => {
  beforeEach(() => {
    mockParams.slug = 'polar';
  });

  it('has «‹ Botiga», the category, the options and «La teva comanda» beside them', async () => {
    await render(withCart(<ProductScreen />));
    expect((await screen.findByRole('link', { name: '‹ Botiga' })).props.accessibilityHint).toBe('/botiga');
    expect(await screen.findByText('Roba')).toBeTruthy();
    expect(within(panel()).getByText('La teva comanda')).toBeTruthy();
    expect(screen.getAllByLabelText('Tria la talla').length).toBeGreaterThan(0);
    // Same page header and tabs as the listing.
    expect(screen.getByTestId('section:botiga/capcalera')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Productes' }).props.accessibilityState).toMatchObject({ selected: true });
  });

  it('«Afegir a la comanda» adds the choice to the panel in place, without the drawer', async () => {
    await render(withCart(<ProductScreen />));
    await fireEvent.press(await screen.findByLabelText('M'));
    await fireEvent.press(screen.getByRole('button', { name: 'Afegir a la comanda' }));
    expect(addToCart).toHaveBeenCalledWith({ productId: 'p-polar', model: 'Home', color: 'gris', size: 'M', quantity: 1 });
    expect(await within(panel()).findByText('Home · Gris marí · M · 1 × 35,00 €')).toBeTruthy();
    expect(screen.getByText('✓ Polar CAM 9B afegit a la comanda')).toBeTruthy();
    expect(screen.queryByTestId('cart-drawer')).toBeNull();
  });

  it('on phones the add button stays in the page and the bottom bar shows the order', async () => {
    mockWidth = 390;
    cart = [{ productId: 'p-buf', model: '', color: '', size: '', quantity: 1, product: buf }];
    await render(withCart(<ProductScreen />));
    expect(await screen.findByRole('button', { name: 'Tria la talla' })).toBeTruthy();
    expect(within(await screen.findByTestId('order-bar')).getByText('1 article · 8,00 €')).toBeTruthy();
  });
});

describe('cart page', () => {
  it('lists big rows with the line total and «N × preu», and a «Resum» to pay', async () => {
    cart = [
      { productId: 'p-polar', model: 'Home', color: 'gris', size: 'M', quantity: 2, product: polar },
      { productId: 'p-buf', model: '', color: '', size: '', quantity: 1, product: buf },
    ];
    await render(withCart(<CartScreen />));
    // The same editable page header as the rest of the Botiga, then the tabs.
    expect(screen.getByTestId('section:botiga/capcalera')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Carret 3' }).props.accessibilityState).toMatchObject({ selected: true });
    const rows = await screen.findAllByTestId('cart-line');
    expect(within(rows[0]).getByText('Home · Gris marí · M')).toBeTruthy();
    expect(within(rows[0]).getByText('70,00 €')).toBeTruthy();
    expect(within(rows[0]).getByText('2 × 35,00 €')).toBeTruthy();
    expect(within(rows[0]).getByLabelText('Polar CAM 9B').props.accessibilityHint).toBe('/botiga/polar');
    expect(within(rows[1]).getByText('Mida única')).toBeTruthy();
    expect(screen.getByRole('link', { name: '‹ Continuar comprant' }).props.accessibilityHint).toBe('/botiga');
    const sum = screen.getByTestId('cart-summary');
    expect(within(sum).getByText('Resum')).toBeTruthy();
    expect(within(sum).getByText('Articles')).toBeTruthy();
    expect(within(sum).getByText('3')).toBeTruthy();
    expect(within(sum).getByText('Gratis')).toBeTruthy();
    expect(within(sum).getByText(/unes 3–4 setmanes/)).toBeTruthy();
    expect(screen.getByTestId('cart-pay').props.accessibilityLabel).toBe('Pagar · 78,00 €');
  });

  it('each line has a bin (not «Treure») that removes it', async () => {
    cart = [{ productId: 'p-buf', model: '', color: '', size: '', quantity: 2, product: buf }];
    await render(withCart(<CartScreen />));
    const [row] = await screen.findAllByTestId('cart-line');
    expect(within(row).queryByText('Treure')).toBeNull();
    await fireEvent.press(within(row).getByRole('button', { name: 'Elimina Buf Rocobloc' }));
    await waitFor(() => expect(removeFromCart).toHaveBeenCalledWith(expect.objectContaining({ productId: 'p-buf' })));
  });

  it('the header drawer has a bin on each line too', async () => {
    cart = [{ productId: 'p-buf', model: '', color: '', size: '', quantity: 1, product: buf }];
    function Opener() {
      const { openDrawer } = useCart();
      return <Text onPress={openDrawer}>open-drawer</Text>;
    }
    await render(withCart(<Opener />));
    await fireEvent.press(screen.getByText('open-drawer'));
    const drawer = await screen.findByTestId('cart-drawer');
    // «Carret» as the title and the count in words, not «Carret · 1».
    expect(within(drawer).getByText('Carret')).toBeTruthy();
    expect(within(drawer).getByText('1 article')).toBeTruthy();
    expect(within(drawer).queryByText(/Carret · /)).toBeNull();
    await fireEvent.press(await within(drawer).findByRole('button', { name: 'Elimina Buf Rocobloc' }));
    await waitFor(() => expect(removeFromCart).toHaveBeenCalledWith(expect.objectContaining({ productId: 'p-buf' })));
  });

  it('says when the cart is empty, with a way back to the shop', async () => {
    await render(withCart(<CartScreen />));
    expect(await screen.findByText('El carret és buit.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Anar a la botiga' })).toBeTruthy();
  });
});
