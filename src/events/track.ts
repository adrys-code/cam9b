/** Planned route of an outing: GPX parsing, Wikiloc links and which view the "Mapa i track" block shows. */

export type LatLngPoint = { lat: number; lng: number };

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

export type TrackView = 'gpx' | 'wikiloc' | 'pins' | 'file';

/** GPX line > Wikiloc > the place pins > a GPX we can only offer as a download > nothing (hidden). */
export function trackView(v: { hasGpx: boolean; gpxPoints: number; trackUrl: string | null; pins: LatLngPoint[] }): TrackView | null {
  if (v.hasGpx && v.gpxPoints >= 2) return 'gpx';
  if (v.trackUrl) return 'wikiloc';
  if (v.pins.length) return 'pins';
  if (v.hasGpx) return 'file';
  return null;
}

export function gpxFileName(path: string | null): string | null {
  return path ? (path.split('/').pop() ?? path) : null;
}

/** Storage key for an uploaded GPX: <eventId>/<safe-name>.gpx (the tracks bucket policy expects it). */
export function gpxStoragePath(eventId: string, fileName: string): string {
  const base = fileName
    .replace(/\.gpx$/i, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${eventId}/${base || 'track'}.gpx`;
}
