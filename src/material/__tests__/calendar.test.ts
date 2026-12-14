import { coverEnd, dayLoads, isLate, isOverdueOn, reservationsOn } from '@/material/calendar';
import type { GearReservation } from '@/material/types';

function res(over: Partial<GearReservation>): GearReservation {
  return {
    id: 'r',
    item_id: 'i1',
    user_id: 'u1',
    qty: 1,
    pickup_date: '2026-12-10',
    return_date: '2026-12-12',
    status: 'reserved',
    incident: null,
    picked_up_at: null,
    returned_at: null,
    created_at: '2026-12-01T00:00:00Z',
    item_name: 'Corda',
    member_name: 'Bernat',
    member_avatar_path: null,
    ...over,
  };
}

const TODAY = '2026-12-14';

describe('coverEnd', () => {
  it('is the return date for a reservation on time', () => {
    expect(coverEnd(res({ status: 'picked_up', return_date: '2026-12-20' }), TODAY)).toBe('2026-12-20');
  });
  it('extends a picked-up reservation past its return date until today', () => {
    expect(coverEnd(res({ status: 'picked_up', return_date: '2026-12-11' }), TODAY)).toBe(TODAY);
  });
  it('does not extend a reserved one that was never picked up', () => {
    expect(coverEnd(res({ status: 'reserved', return_date: '2026-12-11' }), TODAY)).toBe('2026-12-11');
  });
  it('does not extend before today is known', () => {
    expect(coverEnd(res({ status: 'picked_up', return_date: '2026-12-11' }), null)).toBe('2026-12-11');
  });
});

describe('reservationsOn', () => {
  it('includes both ends of [pickup_date, return_date]', () => {
    const r = res({ pickup_date: '2026-12-10', return_date: '2026-12-12' });
    expect(reservationsOn([r], '2026-12-09', TODAY)).toEqual([]);
    expect(reservationsOn([r], '2026-12-10', TODAY)).toEqual([r]);
    expect(reservationsOn([r], '2026-12-12', TODAY)).toEqual([r]);
    expect(reservationsOn([r], '2026-12-13', TODAY)).toEqual([]);
  });

  it('keeps an overdue picked-up reservation on every day until today, not after', () => {
    const r = res({ status: 'picked_up', return_date: '2026-12-11' });
    expect(reservationsOn([r], '2026-12-13', TODAY)).toEqual([r]);
    expect(reservationsOn([r], TODAY, TODAY)).toEqual([r]);
    expect(reservationsOn([r], '2026-12-15', TODAY)).toEqual([]);
  });

  it('lists overdue first, then picked up, then reserved by pickup date', () => {
    const reservedLate = res({ id: 'a', status: 'reserved', pickup_date: '2026-12-14', return_date: '2026-12-16' });
    const reservedEarly = res({ id: 'b', status: 'reserved', pickup_date: '2026-12-13', return_date: '2026-12-16' });
    const holding = res({ id: 'c', status: 'picked_up', pickup_date: '2026-12-12', return_date: '2026-12-18' });
    const late = res({ id: 'd', status: 'picked_up', pickup_date: '2026-12-01', return_date: '2026-12-05' });
    expect(reservationsOn([reservedLate, reservedEarly, holding, late], TODAY, TODAY).map((r) => r.id)).toEqual([
      'd',
      'c',
      'b',
      'a',
    ]);
  });
});

describe('isOverdueOn', () => {
  const r = res({ status: 'picked_up', return_date: '2026-12-11' });
  it('is false up to the return date and true on the extra days', () => {
    expect(isOverdueOn(r, '2026-12-11')).toBe(false);
    expect(isOverdueOn(r, '2026-12-12')).toBe(true);
  });
  it('is never true for a reserved one', () => {
    expect(isOverdueOn(res({ status: 'reserved', return_date: '2026-12-11' }), '2026-12-12')).toBe(false);
  });
});

describe('dayLoads', () => {
  it('sums units per day and counts the overdue ones', () => {
    const late = res({ id: 'l', status: 'picked_up', qty: 2, pickup_date: '2026-12-08', return_date: '2026-12-12' });
    const next = res({ id: 'n', status: 'reserved', qty: 3, pickup_date: '2026-12-13', return_date: '2026-12-15' });
    const loads = dayLoads([late, next], ['2026-12-07', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'], TODAY);
    expect(loads.get('2026-12-07')).toBeUndefined();
    expect(loads.get('2026-12-12')).toEqual({ units: 2, overdueUnits: 0 });
    expect(loads.get('2026-12-13')).toEqual({ units: 5, overdueUnits: 2 });
    expect(loads.get('2026-12-14')).toEqual({ units: 5, overdueUnits: 2 });
    expect(loads.get('2026-12-15')).toEqual({ units: 3, overdueUnits: 0 });
    expect(loads.get('2026-12-16')).toBeUndefined();
  });
});

describe('isLate', () => {
  it('flags any open reservation past its return date, once today is known', () => {
    expect(isLate(res({ status: 'reserved', return_date: '2026-12-13' }), TODAY)).toBe(true);
    expect(isLate(res({ status: 'picked_up', return_date: TODAY }), TODAY)).toBe(false);
    expect(isLate(res({ status: 'picked_up', return_date: '2026-12-13' }), null)).toBe(false);
  });
});
