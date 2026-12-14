export type Activity = 'hiking' | 'trail' | 'climbing' | 'gear';

// Static photos served from `public/` by the web export. Add a file there and its URL here.
export const ACTIVITY_PHOTOS: Record<Activity, string[]> = {
  hiking: ['/seed/20261212_vallibierna.jpg', '/seed/20261107_pedraforca.jpg'],
  trail: ['/activities/trailrun.jpg'],
  climbing: ['/activities/escalada.jpg', '/seed/rocobloc_2026.jpg', '/seed/rocobloc_2025.jpg'],
  gear: ['/activities/material.jpg'],
};
