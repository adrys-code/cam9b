/**
 * Place search with OpenStreetMap Nominatim (free, https://operations.osmfoundation.org/policies/nominatim/).
 * Policy: at most 1 request per second, no autocomplete (callers search only on an explicit
 * submit), attribution shown on the map. We send only the query and the UI language: no
 * personal data, no cookies. The native app names itself in the User-Agent, as the policy asks
 * (browsers send their own and the Referer).
 */
import { Platform } from 'react-native';

export type PlaceResult = { lat: number; lng: number; label: string };

const ENDPOINT = 'https://nominatim.openstreetmap.org/search';
export const MIN_INTERVAL_MS = 1000;
/**
 * Where the club goes: Spain, Andorra, and the neighbours of the Pyrenees and the Alps. Limiting
 * the search keeps homonyms elsewhere in the world out of the five results.
 */
const COUNTRIES = 'es,ad,fr,pt,it,ch';
const APP_HEADERS = Platform.OS === 'web' ? undefined : { 'User-Agent': 'cam9b-app (+https://cam9b.pages.dev)' };

let last = -Infinity;

/** Tests only. */
export function __resetGeocodeClock() {
  last = -Infinity;
}

type Clock = { now?: () => number; sleep?: (ms: number) => Promise<void> };
const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function searchPlaces(query: string, lang: 'ca' | 'es', clock: Clock = {}): Promise<PlaceResult[]> {
  const q = query.trim();
  if (!q) return [];
  const now = clock.now ?? Date.now;
  const wait = last + MIN_INTERVAL_MS - now();
  if (wait > 0) await (clock.sleep ?? realSleep)(wait);
  last = now();
  const params = new URLSearchParams({ format: 'jsonv2', q, countrycodes: COUNTRIES, 'accept-language': lang, limit: '5' });
  const res = await fetch(`${ENDPOINT}?${params}`, { credentials: 'omit', headers: APP_HEADERS });
  if (!res.ok) throw new Error('geocode failed');
  const rows = (await res.json()) as { lat: string; lon: string; display_name: string }[];
  return rows
    .map((r) => ({ lat: Number(r.lat), lng: Number(r.lon), label: r.display_name }))
    .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));
}
