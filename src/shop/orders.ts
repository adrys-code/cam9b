import { orderRef, variantLabel } from '../../supabase/functions/_shared/shopCatalogue';

/**
 * Botiga orders as the app shows them: the buyer's progress (Les meves comandes, the order page)
 * and the admins' lists (Admin › Botiga): «Per encarregar», counts and the supplier's CSV. Pure.
 */

export type OrderStatus = 'pending' | 'processing' | 'paid' | 'ordered' | 'ready' | 'picked_up' | 'cancelled';

export type OrderLine = {
  productId: string | null;
  productName: string;
  model: string;
  color: string;
  colorName: string;
  size: string;
  photo: string | null;
  quantity: number;
  unitPriceCents: number;
};

export type Order = {
  id: string;
  number: number;
  userId: string | null;
  buyerName: string;
  /** The buyer's role now (admins' list: soci / no soci); null when unknown. */
  buyerRole?: string | null;
  status: OrderStatus;
  /** What was paid: the lines plus the handling fee. */
  totalCents: number;
  /** The handling fee («Despeses de gestió») included in totalCents; 0 or absent = none. */
  handlingCents?: number;
  createdAt: string;
  paidAt: string | null;
  orderedAt: string | null;
  readyAt: string | null;
  pickedUpAt: string | null;
  lines: OrderLine[];
};

/** «#B-0007». */
export const orderLabel = (o: Pick<Order, 'number'>) => `#${orderRef(o.number)}`;

/** The four steps the buyer follows: Pagada → Encarregada → Llesta per recollir → Recollida. */
export const STEPS = ['paid', 'ordered', 'ready', 'picked_up'] as const;
export type Step = (typeof STEPS)[number];

/** How many steps are done (0–4): a paid order has done 1. Pending/processing/cancelled: 0. */
export function stepsDone(status: OrderStatus): number {
  const i = (STEPS as readonly string[]).indexOf(status);
  return i < 0 ? 0 : i + 1;
}

/** The buyer's orders worth listing: paid onwards, plus a payment being confirmed. Newest first. */
export function visibleOrders(orders: Order[]): Order[] {
  return orders
    .filter((o) => o.status !== 'pending' && o.status !== 'cancelled')
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
}

/** "Polar CAM 9B · Home · Gris marí · M ×2" */
export function lineText(l: Pick<OrderLine, 'productName' | 'model' | 'colorName' | 'size' | 'quantity'>, withQuantity = true): string {
  const v = variantLabel({ model: l.model, colorName: l.colorName, size: l.size });
  return `${l.productName}${v ? ` · ${v}` : ''}${withQuantity && l.quantity > 1 ? ` ×${l.quantity}` : ''}`;
}

export type AdminFilter = 'paid' | 'ordered' | 'ready' | 'picked_up' | 'all';

/** The admins' list: orders that were paid (a payment being confirmed shows under «Totes»). */
export function adminOrders(orders: Order[], filter: AdminFilter): Order[] {
  const list = orders.filter((o) => (filter === 'all' ? o.status !== 'pending' && o.status !== 'cancelled' : o.status === filter));
  return list.sort((a, b) => b.number - a.number);
}

export type ShopCounts = { toOrder: number; ordered: number; ready: number; soldThisYearCents: number };

/** The four figures on top of Admin › Botiga ("this year" = the Madrid year of `today`). */
export function shopCounts(orders: Order[], today: string): ShopCounts {
  const year = today.slice(0, 4);
  const paid = orders.filter((o) => stepsDone(o.status) > 0);
  return {
    toOrder: orders.filter((o) => o.status === 'paid').length,
    ordered: orders.filter((o) => o.status === 'ordered').length,
    ready: orders.filter((o) => o.status === 'ready').length,
    soldThisYearCents: paid.filter((o) => (o.paidAt ?? '').slice(0, 4) === year).reduce((s, o) => s + o.totalCents, 0),
  };
}

/** An order a «Per encarregar» row comes from: its label and who placed it. */
export type ToOrderRef = { id: string; label: string; buyerName: string };
export type ToOrderRow = {
  key: string;
  productName: string;
  variant: string;
  quantity: number;
  orders: string[];
  orderIds: string[];
  refs: ToOrderRef[];
};

/** «Per encarregar» order by order: the paid, not-yet-ordered orders, oldest first. */
export function toOrderByOrder(orders: Order[]): Order[] {
  return orders.filter((o) => o.status === 'paid').sort((a, b) => a.number - b.number);
}

/**
 * «Per encarregar»: what the paid, not-yet-ordered orders add up to, per product and variant, in
 * catalogue-ish order (product name, then variant), with the orders each row comes from.
 */
export function toOrderList(orders: Order[]): ToOrderRow[] {
  const rows = new Map<string, ToOrderRow>();
  for (const o of toOrderByOrder(orders)) {
    for (const l of o.lines) {
      const variant = variantLabel({ model: l.model, colorName: l.colorName, size: l.size });
      const key = `${l.productId ?? l.productName}|${l.model}|${l.color}|${l.size}`;
      const row = rows.get(key) ?? { key, productName: l.productName, variant, quantity: 0, orders: [], orderIds: [], refs: [] };
      row.quantity += l.quantity;
      if (!row.orderIds.includes(o.id)) {
        row.orderIds.push(o.id);
        row.orders.push(orderLabel(o));
        row.refs.push({ id: o.id, label: orderLabel(o), buyerName: o.buyerName });
      }
      rows.set(key, row);
    }
  }
  return [...rows.values()].sort((a, b) => a.productName.localeCompare(b.productName, 'ca') || a.variant.localeCompare(b.variant, 'ca'));
}

/** One CSV field (as memberExport's): a leading = + - @ would run as a formula in Excel. */
function field(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[;"\r\n]/.test(safe) || safe !== value ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** The supplier's CSV (semicolon-separated, as Excel reads it in Catalan/Spanish). */
export function toOrderCsv(rows: ToOrderRow[], header: { product: string; variant: string; quantity: string; orders: string }): string {
  const lines = [[header.product, header.variant, header.quantity, header.orders].map((h) => field(h))];
  for (const r of rows) lines.push([field(r.productName), field(r.variant), String(r.quantity), field(r.orders.join(' '))]);
  return `﻿${lines.map((l) => l.join(';')).join('\r\n')}\r\n`;
}
