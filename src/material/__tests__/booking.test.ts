import { addOne, bookingLines, categoryCounts, filterItems, reconcile, step, totalPieces } from '../booking';
import type { GearItem } from '../types';

const item = (id: string, name: string, category: GearItem['category'], notes = ''): GearItem => ({
  id,
  name,
  category,
  photo_path: null,
  total_qty: 3,
  notes,
  archived: false,
  created_at: '',
  updated_at: '',
  catalog_key: null,
});

describe('selection', () => {
  it('adds one unit at a time, never more than are free', () => {
    let sel = addOne({}, 'a', 2);
    expect(sel).toEqual({ a: 1 });
    sel = addOne(sel, 'a', 2);
    expect(sel).toEqual({ a: 2 });
    expect(addOne(sel, 'a', 2)).toBe(sel);
    expect(addOne({}, 'b', 0)).toEqual({});
  });

  it('steps a line up to the free units and drops it at zero', () => {
    expect(step({ a: 1 }, 'a', 1, 3)).toEqual({ a: 2 });
    expect(step({ a: 3 }, 'a', 1, 3)).toEqual({ a: 3 });
    expect(step({ a: 1, b: 2 }, 'a', -1, 3)).toEqual({ b: 2 });
    expect(step({}, 'a', 1, 3)).toEqual({ a: 1 });
  });

  it('keeps the selection within what is free for new dates, dropping what is gone', () => {
    const sel = { a: 3, b: 1, c: 2 };
    expect(reconcile(sel, { a: 2, b: 0, c: 5 })).toEqual({ a: 2, c: 2 });
    // Unknown availability (no dates, still loading): untouched.
    expect(reconcile(sel, null)).toBe(sel);
    // Nothing to change: the same object, so no re-render.
    expect(reconcile({ a: 1 }, { a: 2 })).toEqual({ a: 1 });
  });

  it('counts the pieces and lists the lines in the catalogue order', () => {
    const items = [item('x', 'X', 'climbing'), item('a', 'A', 'climbing'), item('b', 'B', 'snow')];
    const sel = { b: 1, a: 2 };
    expect(totalPieces(sel)).toBe(3);
    expect(totalPieces({})).toBe(0);
    expect(bookingLines(sel, items)).toEqual([
      { itemId: 'a', qty: 2 },
      { itemId: 'b', qty: 1 },
    ]);
  });
});

describe('catalogue', () => {
  const items = [
    item('1', 'Casc', 'climbing'),
    item('2', 'Arnès', 'climbing', 'Talla M'),
    item('3', 'Piolet', 'snow'),
    item('4', 'Corda vella', 'rope'),
  ];

  it('counts the items of each category and in all', () => {
    expect(categoryCounts(items)).toEqual({ all: 4, climbing: 2, snow: 1, rope: 1 });
  });

  it('filters by category and by name or notes, ignoring case and accents', () => {
    expect(filterItems(items, 'all', '').map((i) => i.id)).toEqual(['1', '2', '3', '4']);
    expect(filterItems(items, 'climbing', '').map((i) => i.id)).toEqual(['1', '2']);
    expect(filterItems(items, 'all', 'ARNES').map((i) => i.id)).toEqual(['2']);
    expect(filterItems(items, 'all', 'talla').map((i) => i.id)).toEqual(['2']);
    expect(filterItems(items, 'snow', 'casc')).toEqual([]);
  });
});
