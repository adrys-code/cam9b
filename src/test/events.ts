import type { EventRow } from '@/events/types';

/** Outing-detail columns of an event row that has none set: spread into test fixtures. */
export const NO_OUTING_DETAILS = {
  distance_km: null,
  elevation_gain_m: null,
  duration_text: null,
  level_notes: null,
  itinerary: [],
  price_member: null,
  price_guest: null,
  transport: null,
  guide: null,
} satisfies Partial<EventRow>;
