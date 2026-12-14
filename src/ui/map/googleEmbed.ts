import type { LatLng } from './types';

/** What a read-only Google map shows: a pin, a place searched by name, or a route between two points. */
export type EmbedTarget = { pin: LatLng } | { query: string } | { from: LatLng; to: LatLng };

/**
 * URL of Google's free, keyless map embed (`output=embed`, no Maps API key, no billing).
 * `hl` follows the UI language (ca/es). Returns null when there is nothing to show.
 */
export function googleEmbedUrl(target: EmbedTarget, opts: { zoom?: number; lang?: string } = {}): string | null {
  const hl = opts.lang === 'es' ? 'es' : 'ca';
  const zoom = opts.zoom ?? 15;
  if ('from' in target) {
    return `https://maps.google.com/maps?saddr=${target.from.lat},${target.from.lng}&daddr=${target.to.lat},${target.to.lng}&hl=${hl}&output=embed`;
  }
  if ('pin' in target) return `https://maps.google.com/maps?q=${target.pin.lat},${target.pin.lng}&z=${zoom}&hl=${hl}&output=embed`;
  const q = target.query.trim();
  return q ? `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=${zoom}&hl=${hl}&output=embed` : null;
}

/** A place (text + optional pin) as an embed target: the pin wins, else its text, else nothing. */
export function placeTarget(p: { text: string; lat: number | null; lng: number | null }): EmbedTarget | null {
  if (p.lat != null && p.lng != null) return { pin: { lat: p.lat, lng: p.lng } };
  return p.text.trim() ? { query: p.text.trim() } : null;
}

/** Pins of an outing as a target: one pin, or the route from the first to the second. */
export function pinsTarget(pins: LatLng[]): EmbedTarget | null {
  if (pins.length >= 2) return { from: pins[0], to: pins[1] };
  return pins.length === 1 ? { pin: pins[0] } : null;
}

export type GoogleMapEmbedProps = {
  target: EmbedTarget | null;
  zoom?: number;
  /** Box height in px (default 280). */
  height?: number;
  /** Accessible name of the frame. */
  title: string;
  /** 1 px ink border (aside and track maps). */
  bordered?: boolean;
};
