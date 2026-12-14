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
 * 2 px buttons and inputs, pills round, panels square. `media` (12 px) rounds photos and maps:
 * photo cards, galleries, the Instagram grid and every map. `card` (12 px) rounds small profile
 * cards (admin member grid). No shadows anywhere.
 */
export const radius = { sm: 2, md: 0, lg: 0, media: 12, card: 12, pill: 9999 } as const;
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
 * CSS clamp(min, vw, max) for a viewport `width`. Pass 0 before hydration (see useViewportWidth)
 * and it returns `min`, the phone size, so the static HTML and the first client render agree.
 */
export function clamp(min: number, vw: number, max: number, width: number): number {
  return Math.round(Math.min(max, Math.max(min, (vw * width) / 100)));
}

export const tokens = { colors, fonts, radius, space, layout };
export type Tokens = typeof tokens;
