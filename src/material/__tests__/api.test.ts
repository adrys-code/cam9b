import {
  archiveItem,
  cancelReservation,
  countItemReservations,
  createItem,
  deleteItemForever,
  GearError,
  getAvailability,
  isOverdue,
  listItemReservations,
  listItems,
  listMyReservations,
  listOpenReservations,
  listReservationHistory,
  listReturnedBetween,
  pickUp,
  reserveGear,
  reserveGearMany,
  returnGear,
  updateItem,
} from '../api';
import { ALL_CATEGORIES, CATEGORIES, LEGACY_CATEGORIES } from '../types';
import { Constants } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
    storage: { from: jest.fn() },
    functions: { invoke: jest.fn().mockResolvedValue({ error: null }) },
    auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'u1' } } }) },
  },
}));

const rpc = supabase.rpc as jest.Mock;
const from = supabase.from as jest.Mock;
const invoke = supabase.functions.invoke as jest.Mock;
const storageFrom = supabase.storage.from as jest.Mock;

beforeEach(() => jest.clearAllMocks());

/** A chainable query builder that resolves to `result` and records every call. */
function query(result: { data: unknown; error: unknown; count?: number }) {
  const calls: [string, unknown[]][] = [];
  const builder: Record<string, unknown> = {};
  for (const m of ['select', 'insert', 'update', 'eq', 'in', 'order', 'single', 'range', 'ilike', 'lte', 'or']) {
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

  it('returns without waiting for the notice (email and push go out in the background)', async () => {
    rpc.mockResolvedValue({ data: 'r1', error: null });
    invoke.mockReturnValueOnce(new Promise(() => {}));
    await expect(reserveGear('i1', 2, '2026-12-20', '2026-12-22')).resolves.toBe('r1');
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

describe('reserveGearMany', () => {
  const lines = [
    { itemId: 'i1', qty: 2 },
    { itemId: 'i2', qty: 1 },
  ];

  it('reserves every line in one call and sends the admins one notice', async () => {
    rpc.mockResolvedValue({ data: ['r1', 'r2'], error: null });
    await expect(reserveGearMany(lines, '2026-12-20', '2026-12-22')).resolves.toEqual(['r1', 'r2']);
    expect(rpc).toHaveBeenCalledWith('reserve_gear_many', {
      p_items: [
        { item: 'i1', qty: 2 },
        { item: 'i2', qty: 1 },
      ],
      p_from: '2026-12-20',
      p_to: '2026-12-22',
    });
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith('notify-gear', { body: { reservationIds: ['r1', 'r2'], kind: 'reserved' } });
  });

  it('does not wait for the notice and survives it failing', async () => {
    rpc.mockResolvedValue({ data: ['r1'], error: null });
    invoke.mockReturnValueOnce(new Promise(() => {}));
    await expect(reserveGearMany(lines, '2026-12-20', '2026-12-22')).resolves.toEqual(['r1']);
    invoke.mockRejectedValueOnce(new Error('smtp down'));
    await expect(reserveGearMany(lines, '2026-12-20', '2026-12-22')).resolves.toEqual(['r1']);
  });

  it('refuses an empty booking without calling the database', async () => {
    await expect(reserveGearMany([], '2026-12-20', '2026-12-22')).rejects.toEqual(new GearError('material.errors.invalidQuantity'));
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['not enough', 'material.errors.notEnough'],
    ['invalid dates', 'material.errors.invalidDates'],
    ['invalid quantity', 'material.errors.invalidQuantity'],
    ['archived', 'material.errors.archived'],
    ['not allowed', 'material.errors.notAllowed'],
    ['something else', 'common.error'],
  ])('maps "%s" to %s and sends no notice', async (message, key) => {
    rpc.mockResolvedValue({ data: null, error: { message } });
    await expect(reserveGearMany(lines, '2026-12-20', '2026-12-20')).rejects.toEqual(new GearError(key));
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

  it('returns without an incident and still tells the admins it is back', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await returnGear('r1', '   ');
    expect(rpc).toHaveBeenCalledWith('return_gear', { p_res: 'r1', p_incident: null });
    expect(invoke).toHaveBeenCalledWith('notify-gear', { body: { reservationId: 'r1', kind: 'returned' } });
    expect(invoke).toHaveBeenCalledTimes(1);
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

describe('deleting an item forever', () => {
  const remove = jest.fn();
  beforeEach(() => {
    remove.mockResolvedValue({ data: [], error: null });
    storageFrom.mockReturnValue({ remove });
  });

  it('counts every reservation of an item, past ones included', async () => {
    const calls = query({ data: null, count: 3, error: null });
    await expect(countItemReservations('i1')).resolves.toBe(3);
    expect(from).toHaveBeenCalledWith('gear_reservations');
    expect(calls).toEqual([
      ['select', ['id', { count: 'exact', head: true }]],
      ['eq', ['item_id', 'i1']],
    ]);
  });

  it('deletes through the database, then removes the photo it returns', async () => {
    rpc.mockResolvedValue({ data: 'admin1/casc.jpg', error: null });
    await deleteItemForever('i1');
    expect(rpc).toHaveBeenCalledWith('admin_delete_gear_item', { p_item: 'i1' });
    expect(storageFrom).toHaveBeenCalledWith('gear-photos');
    expect(remove).toHaveBeenCalledWith(['admin1/casc.jpg']);
  });

  it('leaves storage alone without a photo, or for site paths and URLs', async () => {
    for (const data of [null, '/material/casc.jpg', 'https://example.com/casc.jpg']) {
      rpc.mockResolvedValue({ data, error: null });
      await deleteItemForever('i1');
    }
    expect(remove).not.toHaveBeenCalled();
  });

  it('still succeeds when the photo cannot be removed', async () => {
    rpc.mockResolvedValue({ data: 'admin1/casc.jpg', error: null });
    remove.mockRejectedValue(new Error('network'));
    await expect(deleteItemForever('i1')).resolves.toBeUndefined();
  });

  it.each([
    ['open reservations', 'material.errors.openReservations'],
    ['not archived', 'material.errors.notArchived'],
    ['not found', 'material.errors.notFound'],
    ['not allowed', 'material.errors.notAllowed'],
  ])('explains a refusal (%s) and keeps the photo', async (message, key) => {
    rpc.mockResolvedValue({ data: null, error: { message } });
    await expect(deleteItemForever('i1')).rejects.toEqual(new GearError(key));
    expect(remove).not.toHaveBeenCalled();
  });
});

describe('reservations', () => {
  it('lists my reservations with the item name, open ones first', async () => {
    const calls = query({
      data: [{ id: 'r1', status: 'reserved', gear_items: { name: 'Corda' } }],
      error: null,
    });
    await expect(listMyReservations()).resolves.toEqual([
      { id: 'r1', status: 'reserved', item_name: 'Corda', member_name: null, member_avatar_path: null, item_photo_path: null },
    ]);
    expect(from).toHaveBeenCalledWith('gear_reservations');
    expect(calls).toContainEqual(['eq', ['user_id', 'u1']]);
    expect(calls).toContainEqual(['order', ['status', { ascending: true }]]);
    const columns = calls.find(([m]) => m === 'select')?.[1][0] as string;
    expect(columns).not.toMatch(/\*|notified|last_reminded/);
  });

  it('lists open reservations for the admin with item and member (name and photo of each), by return date', async () => {
    const calls = query({
      data: [
        { id: 'r2', gear_items: { name: 'Casc', photo_path: 'a1/casc.jpg' }, profiles: { full_name: 'Bernat', avatar_path: 'u2/avatar.jpg' } },
        { id: 'r3', gear_items: { name: 'Corda' }, profiles: { full_name: 'Carla', avatar_path: null } },
      ],
      error: null,
    });
    await expect(listOpenReservations()).resolves.toEqual([
      { id: 'r2', item_name: 'Casc', member_name: 'Bernat', member_avatar_path: 'u2/avatar.jpg', item_photo_path: 'a1/casc.jpg' },
      { id: 'r3', item_name: 'Corda', member_name: 'Carla', member_avatar_path: null, item_photo_path: null },
    ]);
    expect(calls).toContainEqual(['in', ['status', ['reserved', 'picked_up']]]);
    expect(calls).toContainEqual(['order', ['return_date', { ascending: true }]]);
    const columns = calls.find(([m]) => m === 'select')?.[1][0] as string;
    expect(columns).toContain('profiles(full_name, avatar_path)');
    expect(columns).toContain('gear_items(name, photo_path)');
    expect(columns).not.toMatch(/\*|notified|last_reminded/);
  });
});

describe('listReservationHistory', () => {
  const row = (id: string) => ({ id, gear_items: { name: 'Corda' }, profiles: { full_name: 'Anna', avatar_path: null } });

  it('lists returned and cancelled reservations newest first, one page plus a peek for "more"', async () => {
    const calls = query({ data: [row('a'), row('b'), row('c')], error: null });
    await expect(listReservationHistory({ offset: 0, limit: 2 })).resolves.toEqual({
      rows: [
        { id: 'a', item_name: 'Corda', member_name: 'Anna', member_avatar_path: null, item_photo_path: null },
        { id: 'b', item_name: 'Corda', member_name: 'Anna', member_avatar_path: null, item_photo_path: null },
      ],
      hasMore: true,
    });
    expect(calls).toContainEqual(['in', ['status', ['returned', 'cancelled']]]);
    expect(calls).toContainEqual(['order', ['pickup_date', { ascending: false }]]);
    expect(calls).toContainEqual(['order', ['created_at', { ascending: false }]]);
    expect(calls).toContainEqual(['order', ['id', { ascending: false }]]);
    expect(calls).toContainEqual(['range', [0, 2]]);
    const columns = calls.find(([m]) => m === 'select')?.[1][0] as string;
    expect(columns).toContain('profiles(full_name, avatar_path)');
    expect(columns).not.toMatch(/\*|notified|last_reminded/);
    expect(calls.some(([m]) => m === 'ilike' || m === 'eq')).toBe(false);
  });

  it('has no more when the page is not full, and starts at the offset', async () => {
    const calls = query({ data: [row('c')], error: null });
    await expect(listReservationHistory({ offset: 20, limit: 20 })).resolves.toMatchObject({ hasMore: false });
    expect(calls).toContainEqual(['range', [20, 40]]);
  });

  it('filters by item', async () => {
    const calls = query({ data: [], error: null });
    await listReservationHistory({ offset: 0, limit: 20, itemId: 'i1' });
    expect(calls).toContainEqual(['eq', ['item_id', 'i1']]);
  });

  it('searches item and member names, ignoring accents and case', async () => {
    const calls: [string, unknown[]][] = [];
    const tables: Record<string, unknown[]> = {
      gear_items: [
        { id: 'i1', name: 'Casc Petzl' },
        { id: 'i2', name: 'Corda' },
      ],
      profiles: [
        { id: 'u1', full_name: 'Anna Sòcia' },
        { id: 'u2', full_name: 'Joan Vila' },
      ],
      gear_reservations: [row('a')],
    };
    from.mockImplementation((table: string) => {
      const builder: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'in', 'order', 'range', 'or', 'limit']) {
        builder[m] = (...args: unknown[]) => {
          calls.push([`${table}.${m}`, args]);
          return builder;
        };
      }
      builder.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data: tables[table], error: null }).then(resolve);
      return builder;
    });
    await listReservationHistory({ offset: 0, limit: 20, search: ' SOCIA ' });
    // Only members with reservations are matched, so the id list stays short.
    expect(calls).toContainEqual(['profiles.select', ['id, full_name, gear_reservations!inner(id)']]);
    expect(calls).toContainEqual(['gear_reservations.or', ['user_id.in.(u1)']]);
    await listReservationHistory({ offset: 0, limit: 20, search: 'c' });
    expect(calls).toContainEqual(['gear_reservations.or', ['item_id.in.(i1,i2),user_id.in.(u1)']]);
  });

  it('returns nothing without querying reservations when no item or member matches', async () => {
    from.mockImplementation(() => {
      const builder: Record<string, unknown> = { select: () => builder, limit: () => builder };
      builder.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve);
      return builder;
    });
    await expect(listReservationHistory({ offset: 0, limit: 20, search: 'zzz' })).resolves.toEqual({ rows: [], hasMore: false });
    expect(from).not.toHaveBeenCalledWith('gear_reservations');
  });
});

describe('listItemReservations', () => {
  it('lists every reservation of one item, open and closed, newest first, one page plus a peek', async () => {
    const row = (id: string) => ({ id, gear_items: { name: 'Casc' }, profiles: { full_name: 'Anna', avatar_path: 'u/a.jpg' } });
    const calls = query({ data: [row('a'), row('b')], error: null });
    await expect(listItemReservations({ itemId: 'i1', offset: 20, limit: 1 })).resolves.toEqual({
      rows: [{ id: 'a', item_name: 'Casc', member_name: 'Anna', member_avatar_path: 'u/a.jpg', item_photo_path: null }],
      hasMore: true,
    });
    expect(calls).toContainEqual(['eq', ['item_id', 'i1']]);
    expect(calls).toContainEqual(['in', ['status', ['reserved', 'picked_up', 'returned', 'cancelled']]]);
    expect(calls).toContainEqual(['order', ['pickup_date', { ascending: false }]]);
    expect(calls).toContainEqual(['range', [20, 21]]);
    const columns = calls.find(([m]) => m === 'select')?.[1][0] as string;
    expect(columns).toContain('profiles(full_name, avatar_path)');
    expect(columns).toContain('incident');
    expect(columns).toContain('returned_at');
  });
});

describe('listReturnedBetween', () => {
  it('fetches the returned reservations that may touch the range', async () => {
    const calls = query({ data: [{ id: 'a', gear_items: { name: 'Casc' }, profiles: null }], error: null });
    await expect(listReturnedBetween('2026-12-01', '2026-12-31')).resolves.toEqual([
      { id: 'a', item_name: 'Casc', member_name: null, member_avatar_path: null, item_photo_path: null },
    ]);
    expect(calls).toContainEqual(['eq', ['status', 'returned']]);
    expect(calls).toContainEqual(['lte', ['pickup_date', '2026-12-31']]);
    // A day of slack: returned_at is a timestamp and Madrid runs ahead of UTC.
    expect(calls).toContainEqual(['or', ['return_date.gte.2026-12-01,returned_at.gte.2026-11-30']]);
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
  it('lists the club categories in display order, with the old ones kept apart', () => {
    expect(CATEGORIES).toEqual(['climbing', 'hiking', 'snow', 'tshirts', 'bolting', 'other']);
    expect(LEGACY_CATEGORIES).toEqual(['rope', 'hardware', 'protection', 'camping']);
    expect(new Set(ALL_CATEGORIES).size).toBe(10);
    expect([...ALL_CATEGORIES].sort()).toEqual([...Constants.public.Enums.gear_category].sort());
  });
});
