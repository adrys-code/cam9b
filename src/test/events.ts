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

/** Map pin and track columns of an event row that has none set: spread into test fixtures. */
export const NO_PLACES = {
  cover_focus: null,
  location_lat: null,
  location_lng: null,
  meeting_lat: null,
  meeting_lng: null,
  destination_lat: null,
  destination_lng: null,
  track_url: null,
  track_urls: [],
  track_path: null,
  photo_path: null,
} satisfies Partial<EventRow>;
