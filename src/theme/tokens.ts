// CAM 9B design tokens (docs/DESIGN.md). Change the brand here only: every screen reads these.
//
// The first block is the design palette by name. The second keeps the role names the app has used
// since day one (primary, bg, surface…), remapped onto that palette so older screens follow along.
const palette = {
  paper: '#ECEDE4',
  paperRaised: '#F5F6EF',
  ink: '#16291F',
  ink2: '#24382C',
  muted: '#55604F',
  placeholder: '#D6D9CC',
  mustard: '#E0B23A',
  mustardText: '#B07D0E',
  mustardLight: '#E9C766',
  /** Hairlines on paper (fact rows, checklists): ink at 20 %. */
  hairline: 'rgba(22,41,31,0.2)',
  /** Hairlines on ink (footer bottom bar, hero rules): paper at 25 %. */
  hairlineOnInk: 'rgba(236,237,228,0.25)',
  /** Backdrop behind bottom sheets and dialogs: ink at 45 %. */
  scrim: 'rgba(22,41,31,0.45)',
  /** Behind Botiga product photos (shot on white): the photo's own background, never a surface. */
  productBg: '#FFFFFF',
} as const;

export const colors = {
  ...palette,
  primary: palette.ink,
  bg: palette.paper,
  surface: palette.paperRaised,
  accent: palette.mustard,
  onAccent: palette.ink,
  accentText: palette.mustardText,
  onPrimary: palette.paper,
  /** Secondary text on ink. */
  mutedOnPrimary: 'rgba(236,237,228,0.75)',
  tint: palette.placeholder,
  border: palette.ink,
  body: palette.ink,
  sub: palette.muted,
  danger: '#A3261B',
  success: '#2E6B3F',
} as const;

/**
 * Lines of the GPX tracks on one map ("Track" section), in upload order, and their legend swatches:
 * ink first, then the accent and three earthy tones that read on both map tiles. Cycles past five.
 */
export const trackColors = [palette.ink, palette.mustardText, '#2F5D7C', '#8E3B5E', '#5E7A2B'] as const;

// fontFamily names = the keys passed to useFonts in src/app/_layout.tsx (assets/fonts).
export const fonts = {
  /** Archivo wdth 68 / wght 850: headline line 1, big numerals. Always uppercase. */
  display: 'ArchivoDisplay',
  /** Archivo wdth 75 / wght 800: wordmark, card titles. */
  condensed: 'ArchivoCondensed-ExtraBold',
  /** Archivo wdth 75 / wght 700: ticker strip. */
  condensedBold: 'ArchivoCondensed-Bold',
  serif: 'InstrumentSerif-Regular',
  /** Headline line 2, month headers, accents. */
  serifItalic: 'InstrumentSerif-Italic',
  /** Labels, nav, buttons, chips, meta. Always uppercase with letter spacing. */
  mono: 'IBMPlexMono-Regular',
  monoMedium: 'IBMPlexMono-Medium',
  body: 'Archivo-Regular',
  bodySemiBold: 'Archivo-SemiBold',
  // Older role names, kept so every screen picks up the new type.
  heading: 'ArchivoDisplay',
  headingMedium: 'ArchivoCondensed-ExtraBold',
  bodyMedium: 'Archivo-SemiBold',
} as const;

/**
 * `control` (8 px) rounds every input, select trigger and rectangular button, plus picker cells
 * and small tags; pills round. `media` (12 px) rounds photos and maps: photo cards,
 * galleries, the Instagram grid and every map. `card` (12 px) rounds small cards (admin member
 * grid, catalogue items). `panel` (12 px) rounds every bordered box: detail-page asides, `Card`,
 * the login box, panels inside asides, admin/list cards, popovers, sheets (top corners), menus and
 * dialogs. Full-bleed bands stay square. No shadows. There is no square token on purpose.
 */
export const radius = { control: 8, media: 12, card: 12, panel: 12, pill: 9999 } as const;
export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

/** Mono label letter spacing: 0.1–0.16 em of the font size. */
export const tracking = (fontSize: number, em = 0.12) => Math.round(fontSize * em * 100) / 100;

export const layout = {
  /** Max content width. */
  maxWidth: 1480,
  /** Side padding: clamp(20px, 4vw, 56px). */
  gutter: [20, 4, 56] as const,
  /** Section vertical padding: clamp(80px, 10vw, 140px). */
  section: [80, 10, 140] as const,
  /** Header height, used for sticky offsets. */
  headerHeight: 69,
} as const;

/**
 * The top of every page (docs/DESIGN.md, "Page tops"): `PageHero` (photo) and `PageHeader`
 * (title only) read their sizes from here, so changing a value here changes every page.
 * Triples are clamp(min, vw-or-vh %, max).
 */
export const pageTop = {
  /** Photo hero min height, a % of the window HEIGHT: about half a 900 px desktop viewport. */
  heroMinHeight: [420, 50, 560] as const,
  /** Photo hero: padding above the top row and below the content (of the viewport width). */
  heroPadTop: [16, 3, 40] as const,
  heroPadBottom: [28, 3.5, 48] as const,
  /** Gap between the hero's rows (top row, eyebrow, headline, bottom row). */
  heroGap: [16, 1.8, 24] as const,
  /** Gap between the hero's text column and its aside (date tab, CTA) on wide screens. */
  heroAsideGap: [24, 4, 64] as const,
  /**
   * Height of a picture shown beside the text instead of behind it (event posters: covers with
   * text of their own), of the viewport width; 4:3 on wide screens, full width on phones.
   */
  heroMediaHeight: [160, 16, 240] as const,
  /**
   * Compact hero of detail pages (outings, events, meetings, cròniques): `PageHero variant="detail"`.
   * The home keeps the tall `hero*` values above. Target: ≤ ~340 px at 1440×900 with the title,
   * ≤ ~300 px on a 390×844 phone, so the stats strip and the first content line show unscrolled.
   */
  detail: {
    /** Min height, a % of the window HEIGHT (as heroMinHeight). */
    heroMinHeight: [240, 30, 300] as const,
    heroPadTop: [14, 1.4, 20] as const,
    heroPadBottom: [20, 2, 28] as const,
    heroGap: [10, 0.9, 14] as const,
    /** Gap between the top row and the content in the ink band (no photo). */
    bandGap: [20, 2, 28] as const,
    /** Headline [min, vw, max] per line: line 1 display, line 2 serif. */
    headline: [[34, 4.2, 60], [30, 3.6, 52]] as const,
    /** One step smaller for long titles (a line longer than `longTitle` characters). */
    headlineLong: [[30, 3.6, 52], [28, 3.1, 46]] as const,
    longTitle: 28,
  },
  /** Dark gradient over hero photos: [offset, opacity] from top to bottom. */
  heroScrim: [[0, 0.45], [0.3, 0.05], [0.55, 0.2], [1, 0.86]] as [number, number][],
  /** Title-only header (list and archive pages): top and bottom padding. */
  headerPadTop: [32, 4, 64] as const,
  headerPadBottom: [24, 2.5, 40] as const,
  headerGap: 16,
} as const;

/**
 * Editable sections (src/sections, docs/DESIGN.md "Editable sections"): the ink scrim over a
 * section's background photo (flat enough that paper text reads anywhere on it), the paper gap
 * kept between a last ink/photo section and the ink footer, the editor drawer's width, and the
 * window width from which the open drawer pushes the page aside instead of covering it.
 */
export const sections = {
  photoScrim: [[0, 0.72], [1, 0.86]] as [number, number][],
  footerGap: [40, 5, 64] as const,
  drawerWidth: 460,
  drawerPushFrom: 1024,
} as const;

/**
 * CSS clamp(min, vw, max) for a viewport `width`. Pass 0 before hydration (see useViewportWidth)
 * and it returns `min`, the phone size, so the static HTML and the first client render agree.
 */
export function clamp(min: number, vw: number, max: number, width: number): number {
  return Math.round(Math.min(max, Math.max(min, (vw * width) / 100)));
}

export const tokens = { colors, fonts, radius, space, layout, pageTop, sections };
export type Tokens = typeof tokens;
