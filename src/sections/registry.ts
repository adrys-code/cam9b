import i18next from 'i18next';

import { ABOUT_PHOTOS, HISTORY_PHOTOS, PAGE_HEADER_PHOTOS, SITE_PHOTOS } from '@/public/sitePhotos';
import { SECTION_LANGS, type Background, type Cols, type SectionDefaults, type SectionLang, type Texts } from './model';

/**
 * One editable section and what it shows today: i18n keys (several `text` keys are joined as
 * paragraphs), layout, background and photos. Defaults mirror what renders now, not every string
 * the JSON happens to hold. Addresses are "<page>/<section>" and never change: saved rows hang off them.
 */
export type SectionDef = {
  label?: string;
  title?: string;
  accent?: string;
  text?: string[];
  cols: Cols;
  bg: Background;
  photos?: readonly string[];
  /** Shows automatic data (events, a map, tiles): the drawer says only the wrapper is edited. */
  data?: boolean;
};

export const SECTIONS = {
  'portada/capcalera': {
    label: 'public.eyebrow',
    title: 'public.heroTitle',
    accent: 'public.heroTitleAccent',
    text: ['public.heroText'],
    cols: 1,
    bg: 'photo',
    photos: [SITE_PHOTOS.hero],
  },
  'portada/qui-som': {
    label: 'public.aboutLabel',
    title: 'public.aboutTitle',
    accent: 'public.aboutTitleAccent',
    text: ['public.aboutText1', 'public.aboutText2'],
    cols: 2,
    bg: 'paper',
    photos: [SITE_PHOTOS.about],
  },
  // The three cards (Escalada, Alpinisme, Senderisme) take the section's photos, in order.
  'portada/seccions': {
    label: 'public.sectionsLabel',
    title: 'public.sectionsTitle',
    accent: 'public.sectionsAccent',
    text: ['public.sectionsNote'],
    cols: 1,
    bg: 'paper',
    data: true,
    photos: SITE_PHOTOS.sections,
  },
  'portada/calendari': { title: 'public.upcomingTitle', accent: 'public.upcomingTitleAccent', cols: 1, bg: 'paper', data: true },
  // The three cards (Rocobloc, bulder, festes) take the section's photos, in order.
  'portada/barri': {
    label: 'public.barriLabel',
    title: 'public.barriTitle',
    accent: 'public.barriAccent',
    cols: 1,
    bg: 'ink',
    data: true,
    photos: SITE_PHOTOS.barri,
  },
  'portada/vine': { title: 'public.joinTitle', accent: 'public.joinTitleAccent', text: ['public.joinText'], cols: 1, bg: 'mustard' },
  // The six tiles are the section's photos (up to 6 here, see maxPhotosOf).
  'portada/xarxes': { accent: 'public.instagramTitle', cols: 1, bg: 'paper', data: true, photos: SITE_PHOTOS.instagram },
  'portada/on-som': {
    label: 'public.locationLabel',
    title: 'public.locationTitle',
    accent: 'public.locationTitleAccent',
    text: ['public.locationCity'],
    cols: 2,
    bg: 'paper',
    data: true,
  },
  'qui-som/capcalera': { title: 'aboutPage.title', accent: 'aboutPage.titleAccent', cols: 1, bg: 'photo', photos: [PAGE_HEADER_PHOTOS.quiSom] },
  'qui-som/club': {
    title: 'public.aboutTitle',
    accent: 'public.aboutTitleAccent',
    text: ['aboutPage.clubText1', 'aboutPage.clubText2', 'aboutPage.clubText3'],
    cols: 2,
    bg: 'paper',
    photos: [ABOUT_PHOTOS[1]],
  },
  'qui-som/historia': { title: 'aboutPage.historyTitle', accent: 'aboutPage.historyAccent', cols: 1, bg: 'paper', data: true, photos: HISTORY_PHOTOS },
  'qui-som/funcionem': { title: 'aboutPage.howTitle', accent: 'aboutPage.howAccent', cols: 1, bg: 'ink', data: true },
  'qui-som/que-fem': { title: 'aboutPage.doTitle', cols: 1, bg: 'paper', data: true },
  'qui-som/fes-te-soci': { title: 'aboutPage.joinTitle', text: ['aboutPage.joinText1', 'aboutPage.joinText2'], cols: 1, bg: 'mustard' },
  'qui-som/fotos': { title: 'aboutPage.photosTitle', cols: 1, bg: 'paper', data: true },
  'esdeveniments/capcalera': { title: 'esdeveniments.title', accent: 'esdeveniments.titleAccent', cols: 1, bg: 'photo', photos: [PAGE_HEADER_PHOTOS.esdeveniments] },
  'esdeveniments/fets': { title: 'esdeveniments.moreTitle', accent: 'esdeveniments.moreTitleAccent', cols: 1, bg: 'paper', data: true },
  'esdeveniments/calendari': { title: 'esdeveniments.calendarTitle', accent: 'esdeveniments.calendarTitleAccent', cols: 1, bg: 'paper' },
  'calendari/capcalera': { title: 'events.calendar.title', accent: 'events.calendar.titleAccent', cols: 1, bg: 'photo', photos: [PAGE_HEADER_PHOTOS.calendari] },
  'calendari/subscriu': {
    title: 'events.calendar.subscribeTitle',
    accent: 'events.calendar.subscribeTitleAccent',
    text: ['events.calendar.subscribeText'],
    cols: 1,
    bg: 'paper',
    data: true,
  },
  'calendari/sortides-properes': { title: 'events.calendar.outingsTitle', accent: 'events.calendar.upcomingOutingsTitleAccent', cols: 1, bg: 'paper', data: true },
  'calendari/sortides-fetes': { title: 'events.calendar.outingsTitle', accent: 'events.calendar.outingsTitleAccent', cols: 1, bg: 'paper', data: true },
  'calendari/esdeveniments-fets': { title: 'events.calendar.eventsTitle', accent: 'events.calendar.eventsTitleAccent', cols: 1, bg: 'paper', data: true },
  'sortides/capcalera': { title: 'sortides.title', accent: 'sortides.titleAccent', cols: 1, bg: 'photo', photos: [PAGE_HEADER_PHOTOS.sortides] },
  'sortides/properes': { title: 'sortides.upcomingTitle', accent: 'sortides.upcomingTitleAccent', cols: 1, bg: 'paper', data: true },
  'sortides/fetes': { title: 'sortides.archiveTitle', accent: 'sortides.archiveTitleAccent', cols: 1, bg: 'paper', data: true },
  'botiga/capcalera': { title: 'shop.title', accent: 'shop.titleAccent', cols: 1, bg: 'photo', photos: [PAGE_HEADER_PHOTOS.botiga] },
  'material/capcalera': {
    title: 'material.header.title',
    accent: 'material.header.accent',
    text: ['material.header.intro'],
    cols: 1,
    bg: 'photo',
    photos: [PAGE_HEADER_PHOTOS.material],
  },
  'sortides/mapa': { title: 'placesMap.title', accent: 'placesMap.titleAccent', cols: 1, bg: 'paper', data: true },
} satisfies Record<string, SectionDef>;

export type SectionAddress = keyof typeof SECTIONS;

function textsFor(def: SectionDef, lang: SectionLang): Texts {
  const t = (key: string) => i18next.t(key, { lng: lang });
  return {
    label: def.label ? t(def.label) : '',
    title: def.title ? t(def.title) : '',
    accent: def.accent ? t(def.accent) : '',
    text: (def.text ?? []).map(t).join('\n\n'),
  };
}

/** Today's content of a section, in both languages. */
export function defaultsOf(address: SectionAddress): SectionDefaults {
  const def: SectionDef = SECTIONS[address];
  const texts = {} as SectionDefaults['texts'];
  for (const lang of SECTION_LANGS) texts[lang] = textsFor(def, lang);
  return { texts, cols: def.cols, bg: def.bg, photos: (def.photos ?? []).map((path) => ({ path, x: 50, y: 50 })) };
}

/** The section shows automatic data. */
export const hasData = (address: SectionAddress) => !!(SECTIONS[address] as SectionDef).data;

/** The drawer's title for a section ("Qui som", "Vine a una sortida"…). */
export const sectionNameKey = (address: SectionAddress) => `sections.names.${address.replace('/', '.')}`;

/** The route of each page that has editable sections ("portada" is the home page). */
export const SECTION_PAGE_PATHS: ReadonlySet<string> = new Set(
  Object.keys(SECTIONS).map((a) => {
    const page = a.split('/')[0];
    return page === 'portada' ? '/' : `/${page}`;
  }),
);

/** Whether a route is one of those pages (a trailing slash ignored), known before it renders. */
export function isSectionPage(path: string): boolean {
  const p = path.length > 1 ? path.replace(/\/+$/, '') : path;
  return SECTION_PAGE_PATHS.has(p || '/');
}
