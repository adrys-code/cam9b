// Native (iOS/Android) stub: the map is web-only for now, places stay text-only there.
// Web: MapView.web.tsx (Leaflet + OpenStreetMap). Keep both exports identical.
import type { MapViewProps } from './types';

export const MAP_SUPPORTED = false;

export function MapView(_props: MapViewProps) {
  return null;
}
