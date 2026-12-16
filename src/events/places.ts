import type { EventFormValues } from './schema';
import { isOuting, type EventRow, type EventType } from './types';
import type { LatLngPoint } from './track';

export type PlaceName = 'location' | 'meetingPoint' | 'destination';

/** Form keys of each place: text and its optional map pin. */
export const PLACE_KEYS = {
  location: { lat: 'locationLat', lng: 'locationLng' },
  meetingPoint: { lat: 'meetingLat', lng: 'meetingLng' },
  destination: { lat: 'destinationLat', lng: 'destinationLng' },
} as const;

/**
 * Which place fields a type shows. Meetings and events: one "On es fa" (location). Outings:
 * destination and meeting point; their legacy `location` column is kept but no longer edited.
 */
export function placeFieldsFor(type: EventType): { name: PlaceName; label: string; hint?: string }[] {
  if (isOuting(type)) {
    return [
      { name: 'destination', label: 'events.form.destination' },
      { name: 'meetingPoint', label: 'events.form.meetingPoint', hint: 'events.form.meetingPointHint' },
    ];
  }
  return [{ name: 'location', label: 'events.form.location', hint: 'events.form.locationHint' }];
}

/** "Com arribar": Google Maps directions to the pin, else a search for the text, else nothing. */
export function directionsUrl(p: { text: string; lat: number | null; lng: number | null }): string | null {
  if (p.lat != null && p.lng != null) return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
  const text = p.text.trim();
  return text ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}` : null;
}

type PlaceFormKeys = Pick<
  EventFormValues,
  'locationLat' | 'locationLng' | 'meetingLat' | 'meetingLng' | 'destinationLat' | 'destinationLng' | 'trackUrls'
>;

/** The pins and Wikiloc links of a row, as form values (edit screen; the GPX tracks come from event_tracks). */
export function placeFormValues(e: EventRow): Required<PlaceFormKeys> {
  return {
    locationLat: e.location_lat,
    locationLng: e.location_lng,
    meetingLat: e.meeting_lat,
    meetingLng: e.meeting_lng,
    destinationLat: e.destination_lat,
    destinationLng: e.destination_lng,
    trackUrls: e.track_urls?.length ? e.track_urls : e.track_url ? [e.track_url] : [],
  };
}

/** The pin of a place (text + optional coordinates), or null when it has none. */
export function pinOf(p: { lat: number | null; lng: number | null }): LatLngPoint | null {
  return p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null;
}

/** "Com arribar" section: Google Maps directions from the meeting point pin to the destination pin. */
export function routeDirectionsUrl(from: LatLngPoint, to: LatLngPoint): string {
  return `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}`;
}

/** The place of a row as text + optional pin. */
export function placeOfRow(e: EventRow, name: PlaceName): { text: string; lat: number | null; lng: number | null } {
  if (name === 'meetingPoint') return { text: e.meeting_point, lat: e.meeting_lat, lng: e.meeting_lng };
  if (name === 'destination') return { text: e.destination, lat: e.destination_lat, lng: e.destination_lng };
  return { text: e.location, lat: e.location_lat, lng: e.location_lng };
}
