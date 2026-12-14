// Admin material calendar: which open reservations hold units on a given day. Days are plain
// 'YYYY-MM-DD' strings, so comparing them as strings orders them by date.
import { utcToMadridParts } from '@/events/dates';

import { OPEN_STATUSES, type GearReservation } from './types';

type Covering = Pick<GearReservation, 'status' | 'pickup_date' | 'return_date'>;

/**
 * Last day a reservation holds its units: the return date, or today for a picked-up one that is
 * past its return date (the gear is still out). `today` is null before hydration.
 */
export function coverEnd(r: Covering, today: string | null): string {
  return r.status === 'picked_up' && today !== null && r.return_date < today ? today : r.return_date;
}

const covers = (r: Covering, day: string, today: string | null) => r.pickup_date <= day && day <= coverEnd(r, today);

/** The units are still out on `day` although they were due back earlier. */
export function isOverdueOn(r: Covering, day: string): boolean {
  return r.status === 'picked_up' && day > r.return_date;
}

/** Still out after its return date (same rule as `isOverdue` in ./api, kept here free of Supabase). */
export function isLate(r: Covering, today: string | null): boolean {
  return today !== null && OPEN_STATUSES.includes(r.status) && r.return_date < today;
}

const rank = (r: GearReservation, today: string | null) =>
  isLate(r, today) ? 0 : r.status === 'picked_up' ? 1 : 2;

/** Reservations covering `day`: overdue first, then picked up, then reserved, each by pickup date. */
export function reservationsOn(list: GearReservation[], day: string, today: string | null): GearReservation[] {
  return list
    .filter((r) => covers(r, day, today))
    .sort((a, b) => rank(a, today) - rank(b, today) || a.pickup_date.localeCompare(b.pickup_date));
}

export type DayLoad = { units: number; overdueUnits: number };

/** Units out or reserved on each of `days` (days with none are left out). */
export function dayLoads(list: GearReservation[], days: string[], today: string | null): Map<string, DayLoad> {
  const loads = new Map<string, DayLoad>();
  for (const day of days) {
    let units = 0;
    let overdueUnits = 0;
    for (const r of list) {
      if (!covers(r, day, today)) continue;
      units += r.qty;
      if (isOverdueOn(r, day)) overdueUnits += r.qty;
    }
    if (units > 0) loads.set(day, { units, overdueUnits });
  }
  return loads;
}

// ---- Returned reservations (history), shown apart and muted: they never count as open units. ----

type Returned = Pick<GearReservation, 'pickup_date' | 'return_date' | 'returned_at'>;

/** Last day a returned reservation had the gear: the Madrid day it came back, never before pickup. */
export function returnedEnd(r: Returned): string {
  const back = r.returned_at ? utcToMadridParts(r.returned_at).date : r.return_date;
  return back < r.pickup_date ? r.pickup_date : back;
}

const hadOn = (r: Returned, day: string) => r.pickup_date <= day && day <= returnedEnd(r);

/** Returned reservations that had their gear out on `day`, by pickup date. */
export function pastOn(past: GearReservation[], day: string): GearReservation[] {
  return past.filter((r) => hadOn(r, day)).sort((a, b) => a.pickup_date.localeCompare(b.pickup_date));
}

/** Units of returned reservations out on each of `days` (days with none are left out). */
export function pastLoads(past: GearReservation[], days: string[]): Map<string, number> {
  const loads = new Map<string, number>();
  for (const day of days) {
    const units = past.reduce((n, r) => (hadOn(r, day) ? n + r.qty : n), 0);
    if (units > 0) loads.set(day, units);
  }
  return loads;
}
