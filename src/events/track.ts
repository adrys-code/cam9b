/** Planned route of an outing: GPX parsing, Wikiloc links and which view the "Track" block shows. */

import { trackColors } from '@/theme/tokens';

export type LatLngPoint = { lat: number; lng: number };

/** A GPX of an event (event_tracks row), in the order the organizer gave them. */
export type EventTrack = { id: string; path: string; name: string; position: number };

/** A track in the editor: saved (`id`, `path`) or picked in this form (`file`, uploaded on save). */
export type TrackDraft = { key: string; id?: string; path?: string; name: string; file?: { uri: string; name: string } };

/** Saved tracks as editor rows. */
export function trackDrafts(tracks: EventTrack[]): TrackDraft[] {
  return tracks.map((t) => ({ key: t.id, id: t.id, path: t.path, name: t.name }));
}

const POINT = /<(?:trkpt|rtept)\b([^>]*)>/gi;
const attr = (attrs: string, name: string): number => {
  const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(attrs);
  return m ? Number(m[1]) : NaN;
};

function haversineKm(a: LatLngPoint, b: LatLngPoint): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * Track points (trkpt) or, failing that, route points (rtept) of a GPX file, in order, with the
 * total distance. A light regex reader: no XML library, malformed points are skipped.
 */
export function parseGpx(xml: string): { points: LatLngPoint[]; distanceKm: number } {
  const track: LatLngPoint[] = [];
  const route: LatLngPoint[] = [];
  for (const m of xml.matchAll(POINT)) {
    const lat = attr(m[1], 'lat');
    const lng = attr(m[1], 'lon');
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    (m[0].toLowerCase().startsWith('<trkpt') ? track : route).push({ lat, lng });
  }
  const points = track.length ? track : route;
  let distanceKm = 0;
  for (let i = 1; i < points.length; i++) distanceKm += haversineKm(points[i - 1], points[i]);
  return { points, distanceKm };
}

/** https on wikiloc.com or one of its language subdomains (ca., es., www.). */
export function isWikilocUrl(value: string): boolean {
  try {
    const u = new URL(value.trim());
    return u.protocol === 'https:' && /^([a-z0-9-]+\.)?wikiloc\.com$/i.test(u.hostname);
  } catch {
    return false;
  }
}

/** The trail id of a Wikiloc trail URL ("…/pedraforca-12345678" or "view.do?id=…"), else null. */
export function wikilocTrailId(value: string): string | null {
  if (!isWikilocUrl(value)) return null;
  const u = new URL(value.trim());
  if (/\/view\.do$/i.test(u.pathname)) return /^\d+$/.test(u.searchParams.get('id') ?? '') ? u.searchParams.get('id') : null;
  const m = /-(\d+)\/?$/.exec(u.pathname);
  return m ? m[1] : null;
}

/** The Wikiloc links to save: trimmed, without blanks or repeats, in the order given. */
export function cleanTrackUrls(urls: readonly string[]): string[] {
  return [...new Set(urls.map((u) => u.trim()).filter(Boolean))];
}

/** A readable name for a Wikiloc trail link, from its slug ("…/pica-d-estats-12345678" → "Pica d estats"); else null. */
export function wikilocTitle(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  const slug = (u.pathname.split('/').filter(Boolean).pop() ?? '').replace(/\.do$/i, '');
  if (/^view$/i.test(slug)) return null;
  const words = decodeURIComponent(slug).replace(/-\d+$/, '').replace(/[-_]+/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : null;
}

export type TrackView = 'gpx' | 'wikiloc' | 'file';

/**
 * GPX line > Wikiloc > a GPX we can only offer as a download > nothing (hidden). Never the place
 * pins: the route between them is the "Com arribar" section.
 */
export function trackView(v: { hasGpx: boolean; gpxPoints: number; trackUrl: string | null }): TrackView | null {
  if (v.hasGpx && v.gpxPoints >= 2) return 'gpx';
  if (v.trackUrl) return 'wikiloc';
  if (v.hasGpx) return 'file';
  return null;
}

const safeBase = (fileName: string) =>
  fileName
    .replace(/\.gpx$/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

/**
 * Storage key of an uploaded GPX: <eventId>/<safe-name>-<suffix>.gpx (the tracks bucket policy
 * expects <eventId>/…gpx). The suffix keeps two uploads of the same file name apart.
 */
export function trackStoragePath(eventId: string, fileName: string, suffix: string): string {
  return `${eventId}/${safeBase(fileName) || 'track'}-${suffix}.gpx`;
}

/** A short random suffix for `trackStoragePath`. */
export function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8) || 'x';
}

/** The default name of a track: its file name without the folder and .gpx. */
export function trackNameOf(fileName: string): string {
  return (fileName.split('/').pop() ?? fileName).replace(/\.gpx$/i, '');
}

/** The colour of the i-th track on the map and in its legend. */
export function trackColorAt(i: number): string {
  return trackColors[i % trackColors.length];
}
