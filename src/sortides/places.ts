import type { EventRow } from '@/events/types';
import type { LatLng } from '@/ui/map/types';

import { eventHref } from './routes';

/** The place of a crònica: all null = it inherits its outing's place (see `effectivePlace`). */
export type ReportPlace = { place: string | null; place_lat: number | null; place_lng: number | null };

/** A place as a field holds it: text plus an optional pin. */
export type PlaceText = { text: string; lat: number | null; lng: number | null };

/**
 * The columns of an outing the "On hem estat" map needs (all readable by anon), plus the place of
 * its crònica when there is one.
 */
export type OutingPlaceRow = Pick<
  EventRow,
  'id' | 'title' | 'starts_at' | 'type' | 'destination' | 'destination_lat' | 'destination_lng' | 'location' | 'location_lat' | 'location_lng'
> & { report?: ReportPlace | null };

type EventPlaceColumns = Omit<OutingPlaceRow, 'id' | 'starts_at' | 'type' | 'report'>;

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
export function placeOf(e: EventPlaceColumns): (LatLng & { name: string }) | null {
  const [lat, lng, text] =
    e.destination_lat != null && e.destination_lng != null
      ? [e.destination_lat, e.destination_lng, e.destination]
      : e.location_lat != null && e.location_lng != null
        ? [e.location_lat, e.location_lng, e.location]
        : [null, null, ''];
  if (lat == null || lng == null) return null;
  return { name: text.trim() || e.title, lat, lng };
}

/** The crònica's own place: only when it has a pin; otherwise the crònica inherits. */
function reportOverride(r: ReportPlace | null | undefined): PlaceText | null {
  return r && r.place_lat != null && r.place_lng != null ? { text: r.place ?? '', lat: r.place_lat, lng: r.place_lng } : null;
}

/**
 * Where an outing with this crònica went: the crònica's own place when it has a pin, else the
 * outing's (`placeOf`). The one rule for the map, the crònica page and its editor.
 */
export function effectivePlace(e: EventPlaceColumns, report?: ReportPlace | null): (LatLng & { name: string }) | null {
  const own = reportOverride(report);
  return own ? { name: own.text.trim() || e.title, lat: own.lat!, lng: own.lng! } : placeOf(e);
}

/** The outing's place as a field value: destination, else the legacy (or club event) location; text kept without a pin. */
export function eventPlaceValue(e: EventPlaceColumns): PlaceText {
  if (e.destination.trim() || e.destination_lat != null) return { text: e.destination, lat: e.destination_lat, lng: e.destination_lng };
  if (e.location.trim() || e.location_lat != null) return { text: e.location, lat: e.location_lat, lng: e.location_lng };
  return { text: '', lat: null, lng: null };
}

/** `effectivePlace` as a field value (crònica page and editor): the pinned override, else `eventPlaceValue`. */
export function effectivePlaceValue(e: EventPlaceColumns, report?: ReportPlace | null): PlaceText {
  return reportOverride(report) ?? eventPlaceValue(e);
}

/** Same place: same trimmed text and same pin. */
export function samePlace(a: PlaceText, b: PlaceText): boolean {
  return a.text.trim() === b.text.trim() && a.lat === b.lat && a.lng === b.lng;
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
 * result is stable). Past = started before `now`. A past outing with a crònica is pinned where its
 * crònica says (`effectivePlace`) and links to it (/sortides/<id>); any other outing is pinned at
 * its own place and links to /events/<id> (as the archive).
 */
export function buildPlaces(rows: OutingPlaceRow[], reportIds: Iterable<string>, now: Date): MapPlace[] {
  const withReport = new Set(reportIds);
  const groups: { anchor: LatLng; items: { row: OutingPlaceRow; name: string; visit: PlaceVisit }[] }[] = [];
  const sorted = [...rows].sort((a, b) => a.starts_at.localeCompare(b.starts_at) || a.id.localeCompare(b.id));
  for (const row of sorted) {
    const upcoming = new Date(row.starts_at).getTime() >= now.getTime();
    const place = !upcoming && withReport.has(row.id) ? effectivePlace(row, row.report) : placeOf(row);
    if (!place) continue;
    const href = eventHref(row, withReport, now.getTime());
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
