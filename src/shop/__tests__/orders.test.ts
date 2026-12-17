import { adminOrders, lineText, orderLabel, shopCounts, stepsDone, toOrderByOrder, toOrderCsv, toOrderList, visibleOrders, type Order, type OrderLine } from '../orders';

const line = (over: Partial<OrderLine> = {}): OrderLine => ({
  productId: 'p-polar',
  productName: 'Polar CAM 9B',
  model: 'Home',
  color: 'navy',
  colorName: 'Gris marí',
  size: 'M',
  photo: null,
  quantity: 1,
  unitPriceCents: 3500,
  ...over,
});
const BUF = { productId: 'p-buf', productName: 'Buf Rocobloc', model: '', color: '', colorName: '', size: '', unitPriceCents: 800 };

const order = (number: number, status: Order['status'], lines: OrderLine[], paidAt: string | null = '2026-12-17T09:42:00Z'): Order => ({
  id: `o${number}`,
  number,
  userId: 'u1',
  buyerName: 'Anna',
  status,
  totalCents: lines.reduce((s, l) => s + l.quantity * l.unitPriceCents, 0),
  createdAt: `2026-12-${String(number).padStart(2, '0')}T10:00:00Z`,
  paidAt,
  orderedAt: null,
  readyAt: null,
  pickedUpAt: null,
  lines,
});

const ORDERS = [
  order(7, 'paid', [line(), line({ ...BUF, quantity: 2 })]),
  order(6, 'ordered', [line({ productId: 'p-tee', productName: 'Samarreta Rocobloc', model: '', color: 'black', colorName: 'Negre', size: 'L', unitPriceCents: 1500 })]),
  order(5, 'ready', [line({ ...BUF })]),
  order(4, 'picked_up', [line({ model: 'Dona' })], '2025-12-10T10:00:00Z'),
  order(8, 'paid', [line({ ...BUF })]),
  order(9, 'pending', [line()], null),
  order(3, 'cancelled', [line()], null),
  order(2, 'processing', [line()], null),
];

it('labels orders and lines as the mockup does', () => {
  expect(orderLabel({ number: 7 })).toBe('#B-0007');
  expect(lineText(line())).toBe('Polar CAM 9B · Home · Gris marí · M');
  expect(lineText(line({ ...BUF, quantity: 2 }))).toBe('Buf Rocobloc ×2');
});

it('follows the four steps', () => {
  expect(['pending', 'processing', 'paid', 'ordered', 'ready', 'picked_up', 'cancelled'].map((s) => stepsDone(s as Order['status']))).toEqual([0, 0, 1, 2, 3, 4, 0]);
});

it('shows the buyer paid orders and payments being confirmed, newest first', () => {
  expect(visibleOrders(ORDERS).map((o) => o.number)).toEqual([8, 7, 6, 5, 4, 2]);
});

it("filters the admins' list", () => {
  expect(adminOrders(ORDERS, 'paid').map((o) => o.number)).toEqual([8, 7]);
  expect(adminOrders(ORDERS, 'all').map((o) => o.number)).toEqual([8, 7, 6, 5, 4, 2]);
});

it('counts what needs doing and what was sold this year', () => {
  expect(shopCounts(ORDERS, '2026-12-17')).toEqual({ toOrder: 2, ordered: 1, ready: 1, soldThisYearCents: 5100 + 1500 + 800 + 800 });
});

it('adds up «Per encarregar» per product and variant, with its orders', () => {
  const rows = toOrderList(ORDERS);
  expect(rows.map((r) => [r.productName, r.variant, r.quantity, r.orders.join(' ')])).toEqual([
    ['Buf Rocobloc', '', 3, '#B-0007 #B-0008'],
    ['Polar CAM 9B', 'Home · Gris marí · M', 1, '#B-0007'],
  ]);
  const csv = toOrderCsv(rows, { product: 'Producte', variant: 'Variant', quantity: 'Quantitat', orders: 'Comandes' });
  expect(csv).toBe('﻿Producte;Variant;Quantitat;Comandes\r\nBuf Rocobloc;;3;#B-0007 #B-0008\r\nPolar CAM 9B;Home · Gris marí · M;1;#B-0007\r\n');
});

it('tells, in «Per encarregar», who placed each order a row comes from', () => {
  const rows = toOrderList([order(7, 'paid', [line({ ...BUF })]), { ...order(8, 'paid', [line({ ...BUF })]), buyerName: 'Pep' }]);
  expect(rows[0].refs).toEqual([
    { id: 'o7', label: '#B-0007', buyerName: 'Anna' },
    { id: 'o8', label: '#B-0008', buyerName: 'Pep' },
  ]);
});

it('lists «Per encarregar» order by order too: the paid ones, oldest first', () => {
  expect(toOrderByOrder(ORDERS).map((o) => o.number)).toEqual([7, 8]);
});
