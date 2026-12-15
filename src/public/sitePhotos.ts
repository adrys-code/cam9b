// Every static photo on the site, in one place: only the club's own pictures (public/), never stock.
export const SITE_PHOTOS = {
  /** Home hero (full-bleed): the Pedraforca summit. */
  hero: '/seed/20261107_pedraforca.jpg',
  /** Qui som: the group on top of Vallibierna with the club flag. */
  about: '/seed/20261212_vallibierna.jpg',
  /** On som: the open-day poster, at the Masia de la Guineueta. */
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

/** The Qui som page: club photos shared by the members (public/fotos-club/). */
export const ABOUT_PHOTOS = [
  '/fotos-club/cursa-bombers.jpg',
  '/fotos-club/paella-masia.jpg',
  '/fotos-club/refugi.jpg',
  '/fotos-club/pirineu.jpg',
  '/fotos-club/neu.jpg',
  '/fotos-club/raquetes.jpg',
] as const;
