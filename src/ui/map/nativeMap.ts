// Pure helpers of the native map (MapView.tsx, react-native-maps): platform support, coordinate
// mapping and the region that frames what is drawn. No react-native-maps import here.
import { roundCoord, type LatLng } from './types';

export type NativeLatLng = { latitude: number; longitude: number };
export type Region = NativeLatLng & { latitudeDelta: number; longitudeDelta: number };

/**
 * Android draws Google Maps, whose SDK crashes on mount without an API key; the key is baked in
 * at build time (app.config.js sets `extra.nativeMaps`). iOS uses Apple Maps, no key needed.
 */
export function nativeMapsSupported(os: string, extra: unknown): boolean {
  if (os === 'ios') return true;
  if (os !== 'android') return false;
  return (extra as { nativeMaps?: unknown } | null | undefined)?.nativeMaps === true;
}

export const toNative = (p: LatLng): NativeLatLng => ({ latitude: p.lat, longitude: p.lng });
export const fromNative = (c: NativeLatLng): LatLng => ({ lat: roundCoord(c.latitude), lng: roundCoord(c.longitude) });

/** Span (degrees) a phone-wide map (~380 dp) shows at a web zoom level. */
export const deltaForZoom = (zoom: number) => (360 / 2 ** zoom) * 1.5;

export const regionAround = (p: LatLng, zoom: number): Region => ({ ...toNative(p), latitudeDelta: deltaForZoom(zoom), longitudeDelta: deltaForZoom(zoom) });

/**
 * The region that frames `points`, as the web fitBounds: a lone point at `maxZoom` (default 14);
 * several with a margin (wider for tappable markers) and never closer than `maxZoom` (default 15).
 */
export function fitRegion(points: LatLng[], { maxZoom, wide = false }: { maxZoom?: number; wide?: boolean } = {}): Region | null {
  if (!points.length) return null;
  if (points.length === 1) return regionAround(points[0], maxZoom ?? 14);
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const [south, north, west, east] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const margin = wide ? 1.6 : 1.3;
  const least = deltaForZoom(maxZoom ?? 15);
  return {
    latitude: (south + north) / 2,
    longitude: (west + east) / 2,
    latitudeDelta: Math.max((north - south) * margin, least),
    longitudeDelta: Math.max((east - west) * margin, least),
  };
}
