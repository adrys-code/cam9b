import type { ViewStyle } from 'react-native';

export type LatLng = { lat: number; lng: number };

/** Masia de la Guineueta (Nou Barris, Barcelona): the club's home, the default view. */
export const DEFAULT_CENTER: LatLng = { lat: 41.441, lng: 2.17 };
export const DEFAULT_ZOOM = 13;

/** Picked coordinates keep 6 decimals (~10 cm). */
export const roundCoord = (n: number) => Math.round(n * 1e6) / 1e6;

export type MapViewProps = {
  /** One draggable-by-tap pin (picker) or a fixed pin (detail). */
  pin?: LatLng | null;
  /** Extra fixed pins (e.g. meeting point + destination); the view fits them. */
  pins?: LatLng[];
  /** A route line (GPX); the view fits it. */
  line?: LatLng[];
  /** Where to look when there is nothing to fit. Changing it re-centres the map. */
  center?: LatLng;
  zoom?: number;
  /** Tap/click on the map (picker). Without it the map only pans and zooms with its buttons. */
  onPress?: (p: LatLng) => void;
  style?: ViewStyle;
  accessibilityLabel?: string;
};
