import { render, screen, within } from '@testing-library/react-native';

import OrderScreen from '@/app/botiga/comanda/[id]';
import { initI18n } from '@/i18n';
import { getOrder, getShopSettings } from '@/shop/api';
import type { Order } from '@/shop/orders';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/auth/useRequireRole', () => ({ useRequireRole: () => ({ allowed: true, loading: false }) }));
jest.mock('@/shop/CartProvider', () => ({ useCart: () => ({ reload: jest.fn() }) }));
jest.mock('@/shop/api', () => ({ ...jest.requireActual('@/shop/api'), getOrder: jest.fn(), getShopSettings: jest.fn() }));
jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return {
    useLocalSearchParams: () => ({ id: 'o1' }),
    usePathname: () => '/botiga/comanda/o1',
    router: { push: jest.fn() },
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
      <Text {...rest} accessibilityHint={href}>
        {children}
      </Text>
    ),
  };
});

const line = (o: Partial<Order['lines'][number]>): Order['lines'][number] => ({
  productId: 'p',
  productName: 'Producte',
  model: '',
  color: '',
  colorName: '',
  size: '',
  photo: null,
  quantity: 1,
  unitPriceCents: 1000,
  ...o,
});

const order: Order = {
  id: 'o1',
  number: 7,
  userId: 'u1',
  buyerName: 'Ada Prova',
  status: 'paid',
  totalCents: 8500,
  createdAt: '2026-12-17T10:00:00Z',
  paidAt: '2026-12-17T10:05:00Z',
  orderedAt: null,
  readyAt: null,
  pickedUpAt: null,
  lines: [
    line({ productName: 'Polar CAM 9B', model: 'Home', colorName: 'Gris marí', size: 'M', quantity: 2, unitPriceCents: 3500 }),
    line({ productName: 'Gorro CAM 9B', quantity: 1, unitPriceCents: 1500 }),
  ],
};

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  (getOrder as jest.Mock).mockResolvedValue(order);
  (getShopSettings as jest.Mock).mockResolvedValue(jest.requireActual('@/shop/api').DEFAULT_SETTINGS ?? {});
});

it('shows what was bought: each line with its variant, «N × preu», line total, and the order total', async () => {
  await render(<OrderScreen />);
  const box = await screen.findByTestId('order-lines');
  expect(within(box).getByText('Què has comprat')).toBeTruthy();
  expect(within(box).getByText('Polar CAM 9B')).toBeTruthy();
  expect(within(box).getByText('Home · Gris marí · M')).toBeTruthy();
  expect(within(box).getByText('2 × 35,00 €')).toBeTruthy();
  expect(within(box).getByText('70,00 €')).toBeTruthy();
  expect(within(box).getByText('Gorro CAM 9B')).toBeTruthy();
  expect(within(box).getByText('Mida única')).toBeTruthy();
  expect(within(box).getByText('85,00 €')).toBeTruthy();
});

it('shows the handling fee as its own row before the total', async () => {
  (getOrder as jest.Mock).mockResolvedValue({ ...order, totalCents: 9000, handlingCents: 500 });
  await render(<OrderScreen />);
  const box = await screen.findByTestId('order-lines');
  const row = within(box).getByTestId('order-handling');
  expect(within(row).getByText('Despeses de gestió')).toBeTruthy();
  expect(within(row).getByText('5,00 €')).toBeTruthy();
  expect(within(box).getByText('90,00 €')).toBeTruthy();
});

it('shows no handling row when the order had none', async () => {
  await render(<OrderScreen />);
  const box = await screen.findByTestId('order-lines');
  expect(within(box).queryByTestId('order-handling')).toBeNull();
});

it('shows the lines also while the payment is not confirmed', async () => {
  (getOrder as jest.Mock).mockResolvedValue({ ...order, status: 'pending' });
  await render(<OrderScreen />);
  expect(await screen.findByTestId('order-lines')).toBeTruthy();
});
