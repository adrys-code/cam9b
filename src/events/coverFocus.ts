import type { ImageContentPosition } from 'expo-image';

/** A point on a photo, in percentages (0–100) of its width and height. */
export type FocusPoint = { x: number; y: number };

/**
 * `events.cover_focus`: the important point of the event's cover (the people, the summit) and the
 * storage path of the photo it was set on (the event cover or the crònica's first photo), so the
 * point never moves the crop of another photo.
 */
export type CoverFocus = FocusPoint & { path: string };

const isPct = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;

/** The stored jsonb, or null when it is missing or not a valid point. */
export function parseCoverFocus(v: unknown): CoverFocus | null {
  if (!v || typeof v !== 'object') return null;
  const { path, x, y } = v as Record<string, unknown>;
  return typeof path === 'string' && path && isPct(x) && isPct(y) ? { path, x, y } : null;
}

/** The point for the photo at `path`, or null when it was set on another photo (or never). */
export function focusFor(focus: unknown, path: string | null | undefined): FocusPoint | null {
  const f = parseCoverFocus(focus);
  return f && path && f.path === path ? { x: f.x, y: f.y } : null;
}

/** expo-image's contentPosition for a cover crop: the point, or the centre. */
export function contentPositionOf(point: FocusPoint | null | undefined): ImageContentPosition {
  return point ? { left: `${point.x}%`, top: `${point.y}%` } : 'center';
}

/** Same point (both null = both centred). */
export function sameFocus(a: FocusPoint | null, b: FocusPoint | null): boolean {
  return a === b || (!!a && !!b && a.x === b.x && a.y === b.y);
}

const pct = (n: number) => Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;

/** A tap at (x, y) px on a picker of `size`, as a point; null before the picker has a size. */
export function pointFrom(x: number, y: number, size: { width: number; height: number }): FocusPoint | null {
  if (!size.width || !size.height) return null;
  return { x: pct((x / size.width) * 100), y: pct((y / size.height) * 100) };
}
