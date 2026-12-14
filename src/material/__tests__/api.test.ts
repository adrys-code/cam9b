import {
  archiveItem,
  cancelReservation,
  createItem,
  GearError,
  getAvailability,
  isOverdue,
  listItems,
  listMyReservations,
  listOpenReservations,
  pickUp,
  reserveGear,
  returnGear,
  updateItem,
} from '../api';
import { CATEGORIES } from '../types';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
    functions: { invoke: jest.fn().mockResolvedValue({ error: null }) },
    auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'u1' } } }) },
  },
}));

const rpc = supabase.rpc as jest.Mock;
const from = supabase.from as jest.Mock;
const invoke = supabase.functions.invoke as jest.Mock;

beforeEach(() => jest.clearAllMocks());

/** A chainable query builder that resolves to `result` and records every call. */
function query(result: { data: unknown; error: unknown }) {
  const calls: [string, unknown[]][] = [];
  const builder: Record<string, unknown> = {};
  for (const m of ['select', 'insert', 'update', 'eq', 'in', 'order', 'single']) {
    builder[m] = (...args: unknown[]) => {
      calls.push([m, args]);
      return builder;
    };
  }
  builder.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  from.mockReturnValue(builder);
  return calls;
}

describe('reserveGear', () => {
  it('reserves through the database and notifies the admins', async () => {
    rpc.mockResolvedValue({ data: 'r1', error: null });
    await expect(reserveGear('i1', 2, '2026-12-20', '2026-12-22')).resolves.toBe('r1');
    expect(rpc).toHaveBeenCalledWith('reserve_gear', { p_item: 'i1', p_qty: 2, p_from: '2026-12-20', p_to: '2026-12-22' });
    expect(invoke).toHaveBeenCalledWith('notify-gear', { body: { reservationId: 'r1', kind: 'reserved' } });
  });

  it('still succeeds when the email throws or fails', async () => {
    rpc.mockResolvedValue({ data: 'r1', error: null });
    invoke.mockRejectedValueOnce(new Error('smtp down'));
    await expect(reserveGear('i1', 1, '2026-12-20', '2026-12-20')).resolves.toBe('r1');
    invoke.mockResolvedValueOnce({ error: new Error('500') });
    await expect(reserveGear('i1', 1, '2026-12-20', '2026-12-20')).resolves.toBe('r1');
  });

  it.each([
    ['not enough', 'material.errors.notEnough'],
    ['invalid dates', 'material.errors.invalidDates'],
    ['invalid quantity', 'material.errors.invalidQuantity'],
    ['archived', 'material.errors.archived'],
    ['not allowed', 'material.errors.notAllowed'],
    ['something else', 'common.error'],
  ])('maps "%s" to %s and sends no email', async (message, key) => {
    rpc.mockResolvedValue({ data: null, error: { message } });
    await expect(reserveGear('i1', 1, '2026-12-20', '2026-12-20')).rejects.toEqual(new GearError(key));
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe('state changes', () => {
  it('picks up and cancels through the database', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await pickUp('r1');
    expect(rpc).toHaveBeenCalledWith('pick_up_gear', { p_res: 'r1' });
    await cancelReservation('r1');
    expect(rpc).toHaveBeenCalledWith('cancel_gear', { p_res: 'r1' });
    expect(invoke).not.toHaveBeenCalled();
  });

  it('explains a wrong transition', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'invalid state' } });
    await expect(pickUp('r1')).rejects.toEqual(new GearError('material.errors.invalidState'));
  });

  it('returns with an incident and notifies the admins', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await returnGear('r1', '  Corda pelada ');
    expect(rpc).toHaveBeenCalledWith('return_gear', { p_res: 'r1', p_incident: 'Corda pelada' });
    expect(invoke).toHaveBeenCalledWith('notify-gear', { body: { reservationId: 'r1', kind: 'incident' } });
  });

  it('returns without an incident and sends no email', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await returnGear('r1', '   ');
    expect(rpc).toHaveBeenCalledWith('return_gear', { p_res: 'r1', p_incident: null });
    await returnGear('r1', null);
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe('getAvailability', () => {
  it('returns free units by item id', async () => {
    rpc.mockResolvedValue({ data: [{ item_id: 'i1', available: 2 }, { item_id: 'i2', available: 0 }], error: null });
    await expect(getAvailability('2026-12-20', '2026-12-22')).resolves.toEqual({ i1: 2, i2: 0 });
    expect(rpc).toHaveBeenCalledWith('gear_availability', { p_from: '2026-12-20', p_to: '2026-12-22' });
  });
});

describe('items', () => {
  it('lists only active items by default, with explicit columns', async () => {
    const calls = query({ data: [{ id: 'i1' }], error: null });
    await expect(listItems()).resolves.toEqual([{ id: 'i1' }]);
    expect(from).toHaveBeenCalledWith('gear_items');
    expect(calls.find(([m]) => m === 'select')?.[1][0]).not.toBe('*');
    expect(calls).toContainEqual(['eq', ['archived', false]]);
  });

  it('lists archived items too when asked', async () => {
    const calls = query({ data: [], error: null });
    await listItems(true);
    expect(calls.some(([m, a]) => m === 'eq' && a[0] === 'archived')).toBe(false);
  });

  it('creates an item with a trimmed name', async () => {
    const calls = query({ data: { id: 'i9' }, error: null });
    await expect(
      createItem({ name: ' Corda ', category: 'rope', total_qty: 2, notes: '', photo_path: null, catalog_key: null }),
    ).resolves.toBe('i9');
    expect(calls).toContainEqual(['insert', [{ name: 'Corda', category: 'rope', total_qty: 2, notes: '', photo_path: null, catalog_key: null }]]);
  });

  it('updates and archives an item', async () => {
    let calls = query({ data: null, error: null });
    await updateItem('i1', { total_qty: 3 });
    expect(calls).toEqual([['update', [{ total_qty: 3 }]], ['eq', ['id', 'i1']]]);
    calls = query({ data: null, error: null });
    await archiveItem('i1', true);
    expect(calls).toEqual([['update', [{ archived: true }]], ['eq', ['id', 'i1']]]);
  });

  it('explains when a non-admin edits the inventory', async () => {
    query({ data: null, error: { code: '42501', message: 'new row violates row-level security policy' } });
    await expect(createItem({ name: 'x', category: 'other', total_qty: 1, notes: '', photo_path: null, catalog_key: null })).rejects.toEqual(
      new GearError('material.errors.notAllowed'),
    );
  });
});

describe('reservations', () => {
  it('lists my reservations with the item name, open ones first', async () => {
    const calls = query({
      data: [{ id: 'r1', status: 'reserved', gear_items: { name: 'Corda' } }],
      error: null,
    });
    await expect(listMyReservations()).resolves.toEqual([
      { id: 'r1', status: 'reserved', item_name: 'Corda', member_name: null, member_avatar_path: null },
    ]);
    expect(from).toHaveBeenCalledWith('gear_reservations');
    expect(calls).toContainEqual(['eq', ['user_id', 'u1']]);
    expect(calls).toContainEqual(['order', ['status', { ascending: true }]]);
    const columns = calls.find(([m]) => m === 'select')?.[1][0] as string;
    expect(columns).not.toMatch(/\*|notified|last_reminded/);
  });

  it('lists open reservations for the admin with item and member (name and photo), by return date', async () => {
    const calls = query({
      data: [
        { id: 'r2', gear_items: { name: 'Casc' }, profiles: { full_name: 'Bernat', avatar_path: 'u2/avatar.jpg' } },
        { id: 'r3', gear_items: { name: 'Corda' }, profiles: { full_name: 'Carla', avatar_path: null } },
      ],
      error: null,
    });
    await expect(listOpenReservations()).resolves.toEqual([
      { id: 'r2', item_name: 'Casc', member_name: 'Bernat', member_avatar_path: 'u2/avatar.jpg' },
      { id: 'r3', item_name: 'Corda', member_name: 'Carla', member_avatar_path: null },
    ]);
    expect(calls).toContainEqual(['in', ['status', ['reserved', 'picked_up']]]);
    expect(calls).toContainEqual(['order', ['return_date', { ascending: true }]]);
    const columns = calls.find(([m]) => m === 'select')?.[1][0] as string;
    expect(columns).toContain('profiles(full_name, avatar_path)');
    expect(columns).not.toMatch(/\*|notified|last_reminded/);
  });
});

describe('isOverdue', () => {
  it('is overdue only when still out after the return date', () => {
    expect(isOverdue({ status: 'picked_up', return_date: '2026-12-13' }, '2026-12-14')).toBe(true);
    expect(isOverdue({ status: 'reserved', return_date: '2026-12-13' }, '2026-12-14')).toBe(true);
    expect(isOverdue({ status: 'picked_up', return_date: '2026-12-14' }, '2026-12-14')).toBe(false);
    expect(isOverdue({ status: 'returned', return_date: '2026-12-01' }, '2026-12-14')).toBe(false);
    expect(isOverdue({ status: 'cancelled', return_date: '2026-12-01' }, '2026-12-14')).toBe(false);
  });
});

describe('CATEGORIES', () => {
  it('lists every category once', () => {
    expect(CATEGORIES).toEqual(['rope', 'hardware', 'protection', 'snow', 'camping', 'other']);
  });
});
