import type { EventRow } from '@/events/types';
import type { LatLng } from '@/ui/map/types';

import { reportHref } from './routes';

/** The columns of an outing the "On hem estat" map needs (all readable by anon). */
export type OutingPlaceRow = Pick<
  EventRow,
  'id' | 'title' | 'starts_at' | 'type' | 'destination' | 'destination_lat' | 'destination_lng' | 'location' | 'location_lat' | 'location_lng'
>;

/** One outing at a place: where its pin's popup links. */
export type PlaceVisit = { eventId: string; title: string; startsAt: string; upcoming: boolean; href: string };

/**
 * A pin of the map: every outing at (about) the same spot. `tone` is 'past' once the club has been
 * there, even if it goes back soon (the popup lists the upcoming visits first); 'upcoming' when all
 * its outings are still ahead.
 */
export type MapPlace = LatLng & { id: string; name: string; tone: 'past' | 'upcoming'; visits: PlaceVisit[] };

/** Outings closer than this are the same place (two organizers never drop the pin on the same metre). */
export const SAME_PLACE_METRES = 250;
/** Zoom of a lone pin and the closest the map gets when fitting several: the region, not the street. */
export const PLACES_MAX_ZOOM = 10;

/** Where an outing went: its destination pin, else the legacy location pin. The meeting point is not a place we have been. */
export function placeOf(e: OutingPlaceRow): (LatLng & { name: string }) | null {
  const [lat, lng, text] =
    e.destination_lat != null && e.destination_lng != null
      ? [e.destination_lat, e.destination_lng, e.destination]
      : e.location_lat != null && e.location_lng != null
        ? [e.location_lat, e.location_lng, e.location]
        : [null, null, ''];
  if (lat == null || lng == null) return null;
  return { name: text.trim() || e.title, lat, lng };
}

/** Great-circle distance in metres. */
function metres(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/**
 * The map's pins: outings with a pin grouped by place (oldest outing anchors the group, so the
 * result is stable). Past = started before `now`. Links: a past outing with a crònica goes to
 * its crònica (/sortides/<id>), any other outing to /events/<id> (as the archive).
 */
export function buildPlaces(rows: OutingPlaceRow[], reportIds: Iterable<string>, now: Date): MapPlace[] {
  const withReport = new Set(reportIds);
  const groups: { anchor: LatLng; items: { row: OutingPlaceRow; name: string; visit: PlaceVisit }[] }[] = [];
  const sorted = [...rows].sort((a, b) => a.starts_at.localeCompare(b.starts_at) || a.id.localeCompare(b.id));
  for (const row of sorted) {
    const place = placeOf(row);
    if (!place) continue;
    const upcoming = new Date(row.starts_at).getTime() >= now.getTime();
    const href = !upcoming && withReport.has(row.id) ? reportHref(row.id, row.type) : `/events/${row.id}`;
    const item = { row, name: place.name, visit: { eventId: row.id, title: row.title, startsAt: row.starts_at, upcoming, href } };
    const group = groups.find((g) => metres(g.anchor, place) <= SAME_PLACE_METRES);
    if (group) group.items.push(item);
    else groups.push({ anchor: { lat: place.lat, lng: place.lng }, items: [item] });
  }
  return groups.map(({ anchor, items }) => {
    const upcoming = items.filter((i) => i.visit.upcoming); // oldest first = soonest first
    const past = items.filter((i) => !i.visit.upcoming).reverse(); // newest first
    const namer = past[0] ?? upcoming[0];
    return {
      id: items[0].row.id,
      name: namer.name,
      lat: anchor.lat,
      lng: anchor.lng,
      tone: past.length > 0 ? 'past' : 'upcoming',
      visits: [...upcoming, ...past].map((i) => i.visit),
    };
  });
}

export type PlacesView =
  | { kind: 'single'; center: LatLng; zoom: number }
  | { kind: 'fit'; southWest: LatLng; northEast: LatLng; maxZoom: number };

/** How the map frames its pins: none (the section hides), one (centred), several (fit their bounds). */
export function placesView(places: LatLng[]): PlacesView | null {
  if (places.length === 0) return null;
  if (places.length === 1) return { kind: 'single', center: { lat: places[0].lat, lng: places[0].lng }, zoom: PLACES_MAX_ZOOM };
  const lats = places.map((p) => p.lat);
  const lngs = places.map((p) => p.lng);
  return {
    kind: 'fit',
    southWest: { lat: Math.min(...lats), lng: Math.min(...lngs) },
    northEast: { lat: Math.max(...lats), lng: Math.max(...lngs) },
    maxZoom: PLACES_MAX_ZOOM,
  };
}
