// Google Maps JavaScript API (official loader, `@googlemaps/js-api-loader`): provider choice, the
// pure option/coordinate mapping, and a once-per-page loader. The loader (8 KB) only touches
// `window` when called, so it is safe to import statically: `loadGoogleMaps` runs in an effect,
// after hydration, and only then is the Google script added to the page.
import { importLibrary, setOptions } from '@googlemaps/js-api-loader';

import { roundCoord, type LatLng } from './types';

export type MapProvider = 'google' | 'leaflet';

export const hasGoogleKey = (key: string | null | undefined): key is string => !!key && key.trim().length > 0;

/** Google when there is a key and it has not failed on this page; else Leaflet + OSM. */
export const pickProvider = (key: string | null | undefined, failed: boolean): MapProvider =>
  hasGoogleKey(key) && !failed ? 'google' : 'leaflet';

/** Map labels follow the UI language (Google supports both ca and es). */
export const mapLanguage = (lang: string | undefined): 'ca' | 'es' => (lang?.toLowerCase().startsWith('es') ? 'es' : 'ca');

/** A Google click/drag position → rounded {lat,lng}. */
export function toLatLng(p: { lat(): number; lng(): number } | null | undefined): LatLng | null {
  return p ? { lat: roundCoord(p.lat()), lng: roundCoord(p.lng()) } : null;
}

export function buildMapOptions({ center, zoom, interactive }: { center: LatLng; zoom: number; interactive: boolean }): google.maps.MapOptions {
  return {
    center,
    zoom,
    // Read-only/track maps: Ctrl/two-finger to zoom, so the page keeps scrolling past them (as
    // Leaflet's scrollWheelZoom off). The picker (in a modal) pans with one finger.
    gestureHandling: interactive ? 'greedy' : 'cooperative',
    clickableIcons: false,
    streetViewControl: false,
    mapTypeControl: false,
    fullscreenControl: false,
    zoomControl: true,
    ...(interactive ? { draggableCursor: 'crosshair' } : {}),
  };
}

export type GoogleLibs = {
  core: google.maps.CoreLibrary;
  maps: google.maps.MapsLibrary;
  marker: google.maps.MarkerLibrary;
};

let loading: Promise<GoogleLibs> | null = null;
let authFailed = false;
let hooked = false;
const authListeners = new Set<() => void>();

/**
 * Loads the API once per page (the language is fixed by the first map shown). Rejects when the
 * script can't load. A bad/blocked key does NOT reject: Google calls `gm_authFailure` instead,
 * see `onGoogleAuthFailure`.
 */
export function loadGoogleMaps(key: string, language: string): Promise<GoogleLibs> {
  loading ??= (async () => {
    installAuthHook();
    setOptions({ key, v: 'weekly', language: mapLanguage(language) });
    const [core, maps, marker] = await Promise.all([importLibrary('core'), importLibrary('maps'), importLibrary('marker')]);
    return { core, maps, marker };
  })().catch((e: unknown) => {
      authFailed = true;
      throw e;
    });
  return loading;
}

function installAuthHook() {
  if (hooked) return;
  hooked = true;
  const w = window as unknown as { gm_authFailure?: () => void };
  const previous = w.gm_authFailure;
  w.gm_authFailure = () => {
    authFailed = true;
    previous?.();
    for (const cb of [...authListeners]) cb();
  };
}

/** Whether Google already failed on this page (new maps go straight to Leaflet). */
export const googleFailed = () => authFailed;

/** Called if Google rejects the key (invalid, billing, referrer). Returns the unsubscribe. */
export function onGoogleAuthFailure(cb: () => void): () => void {
  authListeners.add(cb);
  return () => {
    authListeners.delete(cb);
  };
}

/** Tests only: forget the loaded API and any failure. */
export function resetGoogleMapsForTests() {
  loading = null;
  authFailed = false;
  authListeners.clear();
}
