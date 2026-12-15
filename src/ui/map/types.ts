import type { ViewStyle } from 'react-native';

import { colors } from '@/theme/tokens';

export type LatLng = { lat: number; lng: number };

/** Masia de la Guineueta (Nou Barris, Barcelona): the club's home, the default view. */
export const DEFAULT_CENTER: LatLng = { lat: 41.441, lng: 2.17 };
export const DEFAULT_ZOOM = 13;

/** Picked coordinates keep 6 decimals (~10 cm). */
export const roundCoord = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * A fixed pin that can be tapped (e.g. the /sortides places map). `tone` picks the look: 'past'
 * the usual mustard dot, 'upcoming' a paper dot (both ink-ringed). `label` is its accessible name.
 */
export type MapMarker = LatLng & { tone?: 'past' | 'upcoming'; label?: string };

/** A route line in a colour (one GPX track of several). */
export type MapLine = { points: LatLng[]; color: string };

/** `line` (ink) and `lines` as one list of drawable lines (two points or more). */
export function routeLines(line: LatLng[] | undefined, lines: MapLine[] | undefined): MapLine[] {
  return [...(line ? [{ points: line, color: colors.ink }] : []), ...(lines ?? [])].filter((l) => l.points.length > 1);
}

export type MapViewProps = {
  /** One draggable-by-tap pin (picker) or a fixed pin (detail). */
  pin?: LatLng | null;
  /** Extra fixed pins (e.g. meeting point + destination); the view fits them. */
  pins?: LatLng[];
  /** Tappable pins in two tones; the view fits them. Tapping one calls `onMarkerPress(index)`. */
  markers?: MapMarker[];
  onMarkerPress?: (index: number) => void;
  /** Zoom of a lone pin and the closest a fit gets (default 14 / 15). */
  maxZoom?: number;
  /** A route line (GPX), drawn in ink; the view fits it. */
  line?: LatLng[];
  /** Several route lines (GPX tracks), each in its own colour; the view fits them all. */
  lines?: MapLine[];
  /** Where to look when there is nothing to fit. Changing it re-centres the map. */
  center?: LatLng;
  zoom?: number;
  /** Tap/click on the map (picker). Without it the map only pans and zooms with its buttons. */
  onPress?: (p: LatLng) => void;
  style?: ViewStyle;
  accessibilityLabel?: string;
};
