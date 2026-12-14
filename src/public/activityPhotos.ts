export type Activity = 'hiking' | 'trail' | 'climbing' | 'gear';

// One static photo per activity card, served from `public/` by the web export.
export const ACTIVITY_PHOTOS: Record<Activity, string> = {
  hiking: '/seed/20261212_vallibierna.jpg',
  trail: '/activities/trailrun.jpg',
  climbing: '/activities/escalada.jpg',
  gear: '/activities/material.jpg',
};
