// Every static photo on the site, in one place: only the club's own pictures (public/), never stock.
export const SITE_PHOTOS = {
  /** Home hero (full-bleed): the Pedraforca summit. */
  hero: '/seed/20261107_pedraforca.jpg',
  /** Home «Què fem»: one photo per section (Escalada, Alpinisme, Senderisme). */
  sections: ['/club/roca-2.jpg', '/seed/20261212_vallibierna.jpg', '/fotos-club/refugi.jpg'],
  /** Home «Al barri»: Rocobloc, the bulder at La Masia, the neighbourhood parties. */
  barri: ['/seed/rocobloc_2026.jpg', '/club/bulder-5.jpg', '/fotos-club/paella-masia.jpg'],
  /** Home «Al barri»: the strip under the cards, climbing at the bulder. */
  barriStrip: ['/club/bulder-6.jpg', '/club/bulder-2.jpg', '/club/bulder-4.jpg', '/club/bulder-7.jpg'],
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

/** Qui som «Història»: the photos under the timeline. */
export const HISTORY_PHOTOS = ['/club/roca-5.jpg', '/club/roca-1.jpg', '/club/bulder-1.jpg'] as const;

/** Qui som «Què fem»: the strip of rock-climbing photos under the list. */
export const ROCK_PHOTOS = ['/club/roca-6.jpg', '/club/roca-4.jpg', '/club/roca-3.jpg', '/club/roca-2.jpg'] as const;

/** The photo behind each inner page's header band (every page top looks the same). */
export const PAGE_HEADER_PHOTOS = {
  quiSom: '/club/roca-6.jpg',
  esdeveniments: '/club/bulder-5.jpg',
  calendari: '/fotos-club/neu.jpg',
  sortides: '/fotos-club/raquetes.jpg',
  botiga: '/productes/producte_polar_2.jpg',
  material: '/club/roca-3.jpg',
} as const;
