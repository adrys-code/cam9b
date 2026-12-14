import { ACTIVITY_PHOTOS } from './activityPhotos';

// Every static photo on the site, in one place: only the club's own pictures (public/), never stock.
export const SITE_PHOTOS = {
  /** Home hero (full-bleed): the Pedraforca summit. */
  hero: '/seed/20261107_pedraforca.jpg',
  /** Qui som: the group on top of Vallibierna with the club flag. */
  about: '/seed/20261212_vallibierna.jpg',
  /** On som: the open-day poster, at the Masia de la Guineueta. */
  location: '/seed/jornada_informativa_2026.jpg',
  /** Material band. */
  gear: ACTIVITY_PHOTOS.gear,
  /** Instagram grid: static tiles, each linking to the club's Instagram. */
  instagram: [
    '/seed/20261212_vallibierna.jpg',
    '/seed/rocobloc_2026.jpg',
    '/seed/20261107_pedraforca.jpg',
    '/activities/escalada.jpg',
    '/seed/rocobloc_2025.jpg',
    '/activities/trailrun.jpg',
  ],
} as const;
