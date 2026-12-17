import { fireEvent, render, screen, within } from '@testing-library/react-native';

import AdminShopScreen from '@/app/admin/botiga';
import MyOrdersScreen from '@/app/(private)/profile/comandes';
import CartScreen from '@/app/botiga/carret';
import ShopScreen from '@/app/botiga';
import ProductScreen from '@/app/botiga/[slug]';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { saveCsv } from '@/admin/memberExport';
import { advanceOrders, addToCart, getProduct, listAllOrders, listCart, listMyOrders, listProducts, saveProduct } from '@/shop/api';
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
jest.mock('@/admin/memberExport', () => ({ ...jest.requireActual('@/admin/memberExport'), saveCsv: jest.fn() }));
const mockParams: Record<string, string> = {};
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return {
    router: { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), setParams: jest.fn() },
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
    expect(await screen.findAllByLabelText('Tria una talla')).not.toHaveLength(0);
  });

  it('visitors get «Entra per comprar» instead of adding', async () => {
    signedIn('anon');
    await render(withCart(<ProductScreen />));
    await fireEvent.press(await screen.findByLabelText('M'));
    await fireEvent.press(screen.getAllByLabelText(/Afegir al carret/)[0]);
    expect(await screen.findByTestId('login-gate')).toBeTruthy();
    expect(addToCart).not.toHaveBeenCalled();
  });

  it('adding saves the line and opens the cart drawer', async () => {
    (listCart as jest.Mock).mockResolvedValueOnce([]).mockResolvedValue([{ productId: 'p-polar', model: 'Home', color: 'gris', size: 'M', quantity: 1, product: polar }]);
    await render(withCart(<ProductScreen />));
    await fireEvent.press(await screen.findByLabelText('M'));
    await fireEvent.press(screen.getAllByLabelText(/Afegir al carret/)[0]);
    expect(addToCart).toHaveBeenCalledWith({ productId: 'p-polar', model: 'Home', color: 'gris', size: 'M', quantity: 1 });
    expect(await screen.findByText(/Polar CAM 9B afegit al carret/)).toBeTruthy();
  });
});

describe('cart', () => {
  it('pays the whole cart with «Pagar <total>»', async () => {
    (listCart as jest.Mock).mockResolvedValue([{ productId: 'p-polar', model: 'Home', color: 'gris', size: 'M', quantity: 2, product: polar }]);
    await render(withCart(<CartScreen />));
    const pay = await screen.findByTestId('cart-pay');
    expect(pay.props.accessibilityLabel).toBe('Pagar 70,00 €');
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

  it('edits a product\'s price', async () => {
    mockParams.s = 'productes';
    (listProducts as jest.Mock).mockResolvedValue([polar]);
    await render(<AdminShopScreen />);
    await fireEvent.press(await screen.findByTestId('edit-polar'));
    await fireEvent.changeText(screen.getByTestId('product-price'), '38');
    await fireEvent.press(screen.getByTestId('save-product'));
    expect(saveProduct).toHaveBeenCalledWith(expect.objectContaining({ id: 'p-polar', slug: 'polar', priceCents: 3800 }), 'u1');
  });
});
