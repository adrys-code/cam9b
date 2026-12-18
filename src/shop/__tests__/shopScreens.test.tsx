import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import AdminShopScreen from '@/app/admin/botiga';
import { MyOrders as MyOrdersScreen } from '@/shop/MyOrders';
import CartScreen from '@/app/botiga/carret';
import ShopScreen from '@/app/botiga';
import ProductScreen from '@/app/botiga/[slug]';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { saveCsv } from '@/admin/memberExport';
import { getHandlingFee, setHandlingFee } from '@/membership/fees';
import {
  advanceOrders,
  addToCart,
  deleteCategory,
  getProduct,
  listAllOrders,
  listCart,
  listCategories,
  listMyOrders,
  listProducts,
  saveCategory,
  saveProduct,
  setCategorySorts,
} from '@/shop/api';
import type { ShopCategory } from '@/shop/categories';
import { CartDrawerHost } from '@/shop/CartDrawer';
import { CartProvider } from '@/shop/CartProvider';
import type { Order } from '@/shop/orders';
import { payCart } from '@/shop/pay';
import { confirm } from '@/ui/confirm';

import type { ShopProduct } from '../../../supabase/functions/_shared/shopCatalogue';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn(), hasRole: jest.requireActual('@/auth/AuthProvider').hasRole }));
jest.mock('@/auth/useRequireRole', () => ({ useRequireRole: () => ({ allowed: true, loading: false }) }));
jest.mock('@/membership/api', () => ({ listPendingRequests: jest.fn(() => Promise.resolve([])) }));
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.parse('2026-12-17T12:00:00Z') }));
jest.mock('@/shop/pay', () => ({ payCart: jest.fn() }));
jest.mock('@/ui/confirm', () => ({ confirm: jest.fn() }));
jest.mock('@/membership/fees', () => ({ ...jest.requireActual('@/membership/fees'), getHandlingFee: jest.fn(), setHandlingFee: jest.fn() }));
jest.mock('@/admin/memberExport', () => ({ ...jest.requireActual('@/admin/memberExport'), saveCsv: jest.fn() }));
const mockParams: Record<string, string> = {};
const mockPush = jest.fn();
const mockSetParams = jest.fn();
jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return {
    router: { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), setParams: (...a: unknown[]) => mockSetParams(...a) },
    useRouter: () => ({ push: mockPush, replace: jest.fn() }),
    usePathname: () => '/admin/botiga',
    useLocalSearchParams: () => mockParams,
    Link: ({ href, children, asChild, ...rest }: { href: string; children: React.ReactNode; asChild?: boolean }) =>
      asChild ? children : <Text {...rest} accessibilityHint={href}>{children}</Text>,
  };
});

const polar: ShopProduct = {
  id: 'p-polar',
  slug: 'polar',
  name: 'Polar CAM 9B',
  description: 'Polar del club.',
  priceCents: 3500,
  active: true,
  sort: 10,
  options: {
    models: [{ name: 'Home', colors: ['gris'] }],
    colors: [{ key: 'gris', name: 'Gris marí', hex: '#3A4250' }],
    sizes: ['S', 'M'],
  },
  photos: [{ path: '/productes/producte_polar_2.jpg', color: 'gris' }],
  specs: [],
};
const buf: ShopProduct = { ...polar, id: 'p-buf', slug: 'buf-rocobloc', name: 'Buf Rocobloc', priceCents: 800, options: {}, photos: [] };

const roba: ShopCategory = { id: 'c-roba', slug: 'roba', name: 'Roba', nameEs: 'Ropa', sort: 10 };
const muntanya: ShopCategory = { id: 'c-mun', slug: 'muntanya', name: 'Muntanya i escalada', nameEs: 'Montaña y escalada', sort: 20 };
const casa: ShopCategory = { id: 'c-casa', slug: 'casa', name: 'Per a casa', nameEs: 'Para casa', sort: 40 };
const samarreta: ShopProduct = { ...buf, id: 'p-sam', slug: 'samarreta-rocobloc', name: 'Samarreta Rocobloc', categoryId: 'c-roba' };
const mosqueto: ShopProduct = { ...buf, id: 'p-mos', slug: 'mosqueto', name: 'Mosquetó CAM 9B', categoryId: 'c-mun' };
const gorro: ShopProduct = { ...buf, id: 'p-gorro', slug: 'gorro', name: 'Gorro CAM 9B', active: false, categoryId: 'c-casa' };
const catalogue = [{ ...polar, categoryId: 'c-roba' }, samarreta, mosqueto, { ...buf, categoryId: null }, gorro];

function order(over: Partial<Order>): Order {
  return {
    id: 'o7',
    number: 7,
    userId: 'u1',
    buyerName: 'Anna Soci',
    buyerRole: 'member',
    status: 'paid',
    totalCents: 5100,
    createdAt: '2026-12-17T10:00:00Z',
    paidAt: '2026-12-17T10:01:00Z',
    orderedAt: null,
    readyAt: null,
    pickedUpAt: null,
    lines: [
      { productId: 'p-polar', productName: 'Polar CAM 9B', model: 'Home', color: 'gris', colorName: 'Gris marí', size: 'M', photo: null, quantity: 1, unitPriceCents: 3500 },
      { productId: 'p-buf', productName: 'Buf Rocobloc', model: '', color: '', colorName: '', size: '', photo: null, quantity: 2, unitPriceCents: 800 },
    ],
    ...over,
  };
}

function signedIn(role: 'anon' | 'user' | 'admin') {
  (useAuth as jest.Mock).mockReturnValue(
    role === 'anon'
      ? { role, session: null, profile: null }
      : { role, session: { user: { id: 'u1', email: 'anna@example.com' } }, profile: { id: 'u1', full_name: 'Anna Soci', role } },
  );
}

const withCart = (ui: React.ReactElement) => (
  <CartProvider>
    {ui}
    <CartDrawerHost />
  </CartProvider>
);

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  for (const k of Object.keys(mockParams)) delete mockParams[k];
  signedIn('user');
});

describe('catalogue', () => {
  it('lists the active products with their price', async () => {
    (listProducts as jest.Mock).mockResolvedValue([polar, { ...buf, active: false }]);
    await render(<ShopScreen />);
    expect(await screen.findByTestId('product-polar')).toBeTruthy();
    expect(screen.getByLabelText('Polar CAM 9B, 35,00 €')).toBeTruthy();
    expect(screen.queryByTestId('product-buf-rocobloc')).toBeNull();
  });
  describe('categories', () => {
    beforeEach(() => {
      (listProducts as jest.Mock).mockResolvedValue(catalogue);
      (listCategories as jest.Mock).mockResolvedValue([casa, muntanya, roba]);
    });

    it('shows «Tot» and each category with products on sale, with its count', async () => {
      await render(<ShopScreen />);
      const all = await screen.findByRole('radio', { name: 'Tot, 4 productes' });
      expect(all.props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
      expect(screen.getByRole('radio', { name: 'Roba, 2 productes' })).toBeTruthy();
      expect(screen.getByRole('radio', { name: 'Muntanya i escalada, 1 producte' })).toBeTruthy();
      // «Per a casa» only has a hidden product.
      expect(screen.queryByRole('radio', { name: /Per a casa/ })).toBeNull();
    });

    it('under «Tot», each card says its category', async () => {
      await render(<ShopScreen />);
      const card = await screen.findByTestId('shop-card-polar');
      expect(within(card).getByText('Roba')).toBeTruthy();
      expect(within(screen.getByTestId('shop-card-mosqueto')).getByText('Muntanya i escalada')).toBeTruthy();
      expect(screen.getByTestId('product-buf-rocobloc')).toBeTruthy();
      expect(screen.queryByTestId('product-gorro')).toBeNull();
    });

    it('a chip puts its category in the address; «Tot» takes it out', async () => {
      await render(<ShopScreen />);
      await fireEvent.press(await screen.findByRole('radio', { name: 'Roba, 2 productes' }));
      expect(mockSetParams).toHaveBeenLastCalledWith({ cat: 'roba' });
      await fireEvent.press(screen.getByRole('radio', { name: 'Tot, 4 productes' }));
      expect(mockSetParams).toHaveBeenLastCalledWith({ cat: undefined });
    });

    it('?cat= filters the grid and the cards drop the category', async () => {
      mockParams.cat = 'roba';
      await render(<ShopScreen />);
      const card = await screen.findByTestId('shop-card-polar');
      expect(screen.getByTestId('product-samarreta-rocobloc')).toBeTruthy();
      expect(screen.queryByTestId('product-mosqueto')).toBeNull();
      expect(screen.queryByTestId('product-buf-rocobloc')).toBeNull();
      expect(within(card).queryByText('Roba')).toBeNull();
      expect(screen.getByRole('radio', { name: 'Roba, 2 productes' }).props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
    });

    it('an unknown ?cat= shows everything', async () => {
      mockParams.cat = 'casa';
      await render(<ShopScreen />);
      expect(await screen.findByTestId('product-mosqueto')).toBeTruthy();
      expect(screen.getByRole('radio', { name: 'Tot, 4 productes' }).props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
    });

    it('in Spanish the chips use the Spanish names', async () => {
      initI18n('es');
      try {
        await render(<ShopScreen />);
        expect(await screen.findByRole('radio', { name: 'Ropa, 2 productos' })).toBeTruthy();
        expect(screen.getByRole('radio', { name: 'Todo, 4 productos' })).toBeTruthy();
      } finally {
        initI18n('ca');
      }
    });
  });

  it('without categories there are no chips', async () => {
    (listProducts as jest.Mock).mockResolvedValue([polar]);
    (listCategories as jest.Mock).mockResolvedValue([]);
    await render(<ShopScreen />);
    expect(await screen.findByTestId('product-polar')).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
  });
});

describe('product page', () => {
  beforeEach(() => {
    mockParams.slug = 'polar';
    (getProduct as jest.Mock).mockResolvedValue(polar);
  });

  it('enlarges the photo when it is tapped, and closes it again', async () => {
    await render(withCart(<ProductScreen />));
    await fireEvent.press(await screen.findByRole('button', { name: 'Amplia la foto' }));
    const big = screen.getByTestId('photo-lightbox-image');
    expect(big.props.source.uri).toContain('/productes/');
    await fireEvent.press(screen.getByRole('button', { name: 'Tanca' }));
    expect(screen.queryByTestId('photo-lightbox-image')).toBeNull();
  });

  it('asks for a size before adding', async () => {
    await render(withCart(<ProductScreen />));
    expect(await screen.findAllByLabelText('Tria la talla')).not.toHaveLength(0);
  });

  it('visitors get «Entra per comprar» instead of adding', async () => {
    signedIn('anon');
    await render(withCart(<ProductScreen />));
    await fireEvent.press(await screen.findByLabelText('M'));
    await fireEvent.press(screen.getByRole('button', { name: 'Afegir a la comanda' }));
    expect(await screen.findByTestId('login-gate')).toBeTruthy();
    expect(addToCart).not.toHaveBeenCalled();
  });

  it('adding saves the line and says so on the page', async () => {
    (listCart as jest.Mock).mockResolvedValueOnce([]).mockResolvedValue([{ productId: 'p-polar', model: 'Home', color: 'gris', size: 'M', quantity: 1, product: polar }]);
    await render(withCart(<ProductScreen />));
    await fireEvent.press(await screen.findByLabelText('M'));
    await fireEvent.press(screen.getByRole('button', { name: 'Afegir a la comanda' }));
    expect(addToCart).toHaveBeenCalledWith({ productId: 'p-polar', model: 'Home', color: 'gris', size: 'M', quantity: 1 });
    expect(await screen.findByText('✓ Polar CAM 9B afegit a la comanda')).toBeTruthy();
  });
});

describe('cart', () => {
  it('pays the whole cart with «Pagar · <total>»', async () => {
    (listCart as jest.Mock).mockResolvedValue([{ productId: 'p-polar', model: 'Home', color: 'gris', size: 'M', quantity: 2, product: polar }]);
    await render(withCart(<CartScreen />));
    const pay = await screen.findByTestId('cart-pay');
    expect(pay.props.accessibilityLabel).toBe('Pagar · 70,00 €');
    await fireEvent.press(pay);
    expect(payCart).toHaveBeenCalled();
  });
});

describe('Comandes', () => {
  it('shows each order with its status and links to it', async () => {
    (listMyOrders as jest.Mock).mockResolvedValue([order({}), order({ id: 'o5', number: 5, status: 'ready' }), order({ id: 'o9', number: 9, status: 'pending' })]);
    await render(<MyOrdersScreen />);
    expect(await screen.findByTestId('order-7')).toBeTruthy();
    expect(screen.getByText('#B-0007')).toBeTruthy();
    expect(screen.getByText('#B-0005')).toBeTruthy();
    expect(screen.queryByText('#B-0009')).toBeNull();
    expect(screen.getAllByText(/Polar CAM 9B · Home · Gris marí · M · Buf Rocobloc ×2/)).toHaveLength(2);
  });

  it('says when there are none', async () => {
    (listMyOrders as jest.Mock).mockResolvedValue([]);
    await render(<MyOrdersScreen />);
    expect(await screen.findByText('Encara no has fet cap comanda.')).toBeTruthy();
  });
});

describe('Admin › Botiga', () => {
  beforeEach(() => {
    signedIn('admin');
    (listAllOrders as jest.Mock).mockResolvedValue([
      order({}),
      order({ id: 'o6', number: 6, buyerName: 'Pep', buyerRole: 'user', status: 'ordered', totalCents: 1500, lines: [order({}).lines[1]] }),
    ]);
  });

  it('lists the paid orders first, with the step each takes', async () => {
    await render(<AdminShopScreen />);
    expect(await screen.findByTestId('admin-order-7')).toBeTruthy();
    expect(screen.queryByTestId('admin-order-6')).toBeNull();
    await fireEvent.press(screen.getByTestId('advance-7'));
    expect(advanceOrders).toHaveBeenCalledWith(['o7'], 'ordered');
  });

  it('«Per encarregar» adds up the paid orders, marks them all and downloads the CSV', async () => {
    (confirm as jest.Mock).mockResolvedValue(true);
    await render(<AdminShopScreen />);
    await screen.findByTestId('to-order');
    expect(screen.getByText('Home · Gris marí · M')).toBeTruthy();
    expect(screen.getByText('Mida única')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('mark-all-ordered'));
    expect(advanceOrders).toHaveBeenCalledWith(['o7'], 'ordered');
    await fireEvent.press(screen.getByTestId('to-order-csv'));
    expect((saveCsv as jest.Mock).mock.calls[0][0]).toContain('Polar CAM 9B;Home · Gris marí · M;1;#B-0007');
  });

  it('«Per encarregar» says whose each order is, and can be seen order by order', async () => {
    await render(<AdminShopScreen />);
    const byProduct = await screen.findByTestId('to-order');
    expect(within(byProduct).getAllByText('#B-0007 · Anna Soci').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole('radio', { name: 'Per comanda' }));
    const card = screen.getByTestId('to-order-order-7');
    expect(within(card).getByText('#B-0007')).toBeTruthy();
    expect(within(card).getByText('Anna Soci')).toBeTruthy();
    expect(within(card).getByText('Polar CAM 9B · Home · Gris marí · M')).toBeTruthy();
    expect(within(card).getByText('Buf Rocobloc ×2')).toBeTruthy();
    expect(screen.queryByTestId('to-order-order-6')).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'Per producte' }));
    expect(screen.getByTestId('to-order')).toBeTruthy();
  });

  it('the handling fee has its own tab «Despeses», not «Recollida»', async () => {
    mockParams.s = 'recollida';
    (getHandlingFee as jest.Mock).mockResolvedValue(0);
    await render(<AdminShopScreen />);
    expect(screen.getByRole('tab', { name: 'Despeses' })).toBeTruthy();
    expect(screen.queryByText(/Despeses de gestió de la Botiga/)).toBeNull();
  });

  it('sets the handling fee of Botiga orders paid online in «Despeses» (none by default)', async () => {
    mockParams.s = 'despeses';
    (getHandlingFee as jest.Mock).mockResolvedValue(0);
    (setHandlingFee as jest.Mock).mockResolvedValue(undefined);
    await render(<AdminShopScreen />);
    expect(await screen.findByText('Despeses de gestió de la Botiga: Sense despeses')).toBeTruthy();
    expect(
      screen.getByText("Quan algú paga una comanda de la Botiga online, s'afegeixen com a línia a part («Despeses de gestió»). 0 € = sense despeses."),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Canvia les despeses' }));
    await fireEvent.changeText(screen.getByLabelText('Import (€)'), '200');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa les despeses' }));
    expect(await screen.findByText('Escriu un import vàlid (de 0 a 100 €).')).toBeTruthy();
    expect(setHandlingFee).not.toHaveBeenCalled();
    (getHandlingFee as jest.Mock).mockResolvedValue(500);
    await fireEvent.changeText(screen.getByLabelText('Import (€)'), '5');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa les despeses' }));
    await waitFor(() => expect(setHandlingFee).toHaveBeenCalledWith(500));
    expect(await screen.findByText('Despeses de gestió de la Botiga: 5 €')).toBeTruthy();
    expect(screen.getByText('Despeses de gestió desades.')).toBeTruthy();
  });

  it('edits a product\'s price', async () => {
    mockParams.s = 'productes';
    (listProducts as jest.Mock).mockResolvedValue([polar]);
    await render(<AdminShopScreen />);
    await fireEvent.press(await screen.findByTestId('edit-polar'));
    await fireEvent.changeText(screen.getByTestId('product-price'), '38');
    await fireEvent.press(screen.getByTestId('save-product'));
    expect(saveProduct).toHaveBeenCalledWith(expect.objectContaining({ id: 'p-polar', slug: 'polar', priceCents: 3800 }), 'u1');
  });

  describe('categories', () => {
    beforeEach(() => {
      mockParams.s = 'productes';
      (listProducts as jest.Mock).mockResolvedValue(catalogue);
      (listCategories as jest.Mock).mockResolvedValue([roba, muntanya, casa]);
    });

    it('lists the categories with their Spanish name and product count', async () => {
      await render(<AdminShopScreen />);
      const row = await screen.findByTestId('admin-category-roba');
      expect(within(row).getByText('Roba')).toBeTruthy();
      expect(within(row).getByText('Ropa · 2 productes')).toBeTruthy();
      expect(within(screen.getByTestId('admin-category-casa')).getByText('Para casa · 1 producte')).toBeTruthy();
    });

    it('adds one', async () => {
      await render(<AdminShopScreen />);
      await fireEvent.press(await screen.findByTestId('new-category'));
      await fireEvent.changeText(screen.getByTestId('category-name'), 'Llibres i mapes');
      await fireEvent.changeText(screen.getByTestId('category-name-es'), 'Libros y mapas');
      await fireEvent.press(screen.getByTestId('save-category'));
      expect(saveCategory).toHaveBeenCalledWith({ slug: 'llibres-i-mapes', name: 'Llibres i mapes', nameEs: 'Libros y mapas', sort: 50 }, 'u1');
      expect(listCategories).toHaveBeenCalledTimes(2);
    });

    it('needs a name', async () => {
      await render(<AdminShopScreen />);
      await fireEvent.press(await screen.findByTestId('new-category'));
      await fireEvent.press(screen.getByTestId('save-category'));
      expect(saveCategory).not.toHaveBeenCalled();
      expect(screen.getByText('Posa-hi un nom.')).toBeTruthy();
    });

    it('renames one in both languages, keeping its address', async () => {
      await render(<AdminShopScreen />);
      await fireEvent.press(await screen.findByTestId('edit-category-roba'));
      await fireEvent.changeText(screen.getByTestId('category-name'), 'Roba i gorros');
      await fireEvent.changeText(screen.getByTestId('category-name-es'), 'Ropa y gorros');
      await fireEvent.press(screen.getByTestId('save-category'));
      expect(saveCategory).toHaveBeenCalledWith({ id: 'c-roba', slug: 'roba', name: 'Roba i gorros', nameEs: 'Ropa y gorros', sort: 10 }, 'u1');
    });

    it('moves one down', async () => {
      await render(<AdminShopScreen />);
      await fireEvent.press(await screen.findByTestId('category-down-roba'));
      expect(setCategorySorts).toHaveBeenCalledWith(
        [
          { id: 'c-roba', sort: 20 },
          { id: 'c-mun', sort: 10 },
        ],
        'u1',
      );
    });

    it('deletes one after a confirm that says its products only lose the category', async () => {
      (confirm as jest.Mock).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      await render(<AdminShopScreen />);
      await fireEvent.press(await screen.findByTestId('delete-category-roba'));
      expect(confirm).toHaveBeenCalledWith('Esborrar la categoria «Roba»? Els seus 2 productes es queden sense categoria.');
      expect(deleteCategory).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByTestId('delete-category-roba'));
      expect(deleteCategory).toHaveBeenCalledWith('c-roba');
    });

    it('a product\'s category is picked in its form, «Sense categoria» included', async () => {
      await render(<AdminShopScreen />);
      await fireEvent.press(await screen.findByTestId('edit-polar'));
      expect(screen.getByRole('radio', { name: 'Roba' }).props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
      await fireEvent.press(screen.getByRole('radio', { name: 'Muntanya i escalada' }));
      await fireEvent.press(screen.getByTestId('save-product'));
      expect(saveProduct).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'p-polar', categoryId: 'c-mun' }), 'u1');

      await fireEvent.press(await screen.findByTestId('edit-polar'));
      await fireEvent.press(screen.getByRole('radio', { name: 'Sense categoria' }));
      await fireEvent.press(screen.getByTestId('save-product'));
      expect(saveProduct).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'p-polar', categoryId: null }), 'u1');
    });

    it('hidden products say «Amagat» and are put on sale from their form', async () => {
      await render(<AdminShopScreen />);
      const row = await screen.findByTestId('admin-product-gorro');
      expect(within(row).getByText('Amagat')).toBeTruthy();
      expect(within(screen.getByTestId('admin-product-polar')).queryByText('Amagat')).toBeNull();
      await fireEvent.press(screen.getByTestId('edit-gorro'));
      await fireEvent(screen.getByLabelText('A la venda'), 'valueChange', true);
      await fireEvent.press(screen.getByTestId('save-product'));
      expect(saveProduct).toHaveBeenCalledWith(expect.objectContaining({ id: 'p-gorro', active: true, categoryId: 'c-casa' }), 'u1');
    });

    it('a product needs a price above 0 to be saved', async () => {
      await render(<AdminShopScreen />);
      await fireEvent.press(await screen.findByTestId('edit-gorro'));
      await fireEvent(screen.getByLabelText('A la venda'), 'valueChange', true);
      await fireEvent.changeText(screen.getByTestId('product-price'), '0');
      await fireEvent.press(screen.getByTestId('save-product'));
      expect(saveProduct).not.toHaveBeenCalled();
      expect(screen.getByText('Preu no vàlid.')).toBeTruthy();
    });
  });
});
