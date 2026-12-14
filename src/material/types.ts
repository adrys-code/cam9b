import type { Database } from '@/lib/database.types';

type PublicSchema = Database['public'];

export type GearCategory = PublicSchema['Enums']['gear_category'];
export type GearStatus = PublicSchema['Enums']['gear_status'];
export type GearItem = PublicSchema['Tables']['gear_items']['Row'];

/** Fields an admin sets when creating or editing an item. */
export type GearItemInput = Pick<GearItem, 'name' | 'category' | 'total_qty' | 'notes' | 'photo_path' | 'catalog_key'>;

type ReservationRow = PublicSchema['Tables']['gear_reservations']['Row'];

/**
 * A reservation as the client can read it (the email bookkeeping columns are server-only), with the
 * item name and, in the admin list, the member's name and `profiles.avatar_path` (null in "my reservations").
 */
export type GearReservation = Omit<ReservationRow, 'notified_reserved_at' | 'notified_incident_at' | 'last_reminded_at'> & {
  item_name: string;
  member_name: string | null;
  member_avatar_path: string | null;
};

export const CATEGORIES: GearCategory[] = ['rope', 'hardware', 'protection', 'snow', 'camping', 'other'];

/** Statuses in which a reservation still holds its units. */
export const OPEN_STATUSES: GearStatus[] = ['reserved', 'picked_up'];

/** Statuses of a finished reservation (the admin history). */
export const CLOSED_STATUSES: GearStatus[] = ['returned', 'cancelled'];
