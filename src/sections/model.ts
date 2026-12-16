/**
 * Editable sections (docs/DESIGN.md, "Editable sections"): every section of a page shares one
 * skeleton (label, title, accent, text per language; 1 or 2 columns; one of four backgrounds;
 * up to three photos with a focal point). A saved row in `page_sections` overrides only what it
 * holds: a missing text key, or a null `cols`/`bg`/`photos`, keeps today's default, and an empty
 * string hides that field. No row = the page exactly as it ships.
 */
import { sections } from '@/theme/tokens';

export const SECTION_LANGS = ['ca', 'es'] as const;
export type SectionLang = (typeof SECTION_LANGS)[number];

export const FIELDS = ['label', 'title', 'accent', 'text'] as const;
export type Field = (typeof FIELDS)[number];
export type Texts = Partial<Record<Field, string>>;

/** Max characters per field. Every default fits (tested); the DB checks the same numbers. */
export const LIMITS: Record<Field, number> = { label: 60, title: 40, accent: 40, text: 1200 };

export const BACKGROUNDS = ['paper', 'ink', 'mustard', 'photo'] as const;
export type Background = (typeof BACKGROUNDS)[number];
export type Cols = 1 | 2;
export const MAX_PHOTOS = 3;
/** Sections that hold more photos than MAX_PHOTOS (the database checks the same numbers). */
const PHOTO_LIMITS: Record<string, number> = { 'portada/xarxes': 6 };
/** How many photos a section takes: the home's social-media grid has six tiles. */
export const maxPhotosOf = (address: string): number => PHOTO_LIMITS[address] ?? MAX_PHOTOS;

/** A section photo: storage path in `section-photos` (or a site path like /seed/…) and its focal point in %. */
export type SectionPhoto = { path: string; x: number; y: number };

export type SectionRow = {
  address: string;
  texts: Partial<Record<SectionLang, Texts>>;
  cols: Cols | null;
  bg: Background | null;
  photos: SectionPhoto[] | null;
};

/** What the page shows today for a section, texts already translated. */
export type SectionDefaults = {
  texts: Record<SectionLang, Texts>;
  cols: Cols;
  bg: Background;
  photos: SectionPhoto[];
};

/** The whole editor state: every field of both languages. */
export type SectionValue = {
  texts: Record<SectionLang, Required<Texts>>;
  cols: Cols;
  bg: Background;
  photos: SectionPhoto[];
};

export type Tone = 'paper' | 'ink' | 'mustard';

/** One section as the page renders it. Empty strings are hidden. */
export type ResolvedSection = {
  label: string;
  title: string;
  accent: string;
  text: string;
  paragraphs: string[];
  cols: Cols;
  /** `photo` only when there is a photo to show; otherwise it falls back to `ink`. */
  bg: Background;
  tone: Tone;
  photos: SectionPhoto[];
  bgPhoto: SectionPhoto | null;
  /** A saved row changed something. */
  edited: boolean;
};

export const toneOf = (bg: Background): Tone => (bg === 'paper' ? 'paper' : bg === 'mustard' ? 'mustard' : 'ink');

/** Paragraphs of a text: split on blank lines. */
export function paragraphsOf(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** The photos shown beside the text: only with two columns, without the one used as the background. */
export function sidePhotos(c: { cols: Cols; bg: Background; photos: SectionPhoto[] }): SectionPhoto[] {
  if (c.cols !== 2) return [];
  return c.bg === 'photo' ? c.photos.slice(1) : c.photos;
}

/** The last section of a page is followed by the ink footer: an ink or photo band needs a paper gap. */
export function footerGap(bg: Background, last: boolean): boolean {
  return last && (bg === 'ink' || bg === 'photo');
}

/**
 * The content-width rule (`SectionContainer rule`) separates two paper sections: on a paper section
 * whose neighbour above is paper too, or a plain block of the page (`undefined`). Under an ink,
 * photo or mustard band the band's own edge already separates them, and a rule there reads as a
 * stray line stuck to it.
 */
export function ruleAfter(bg: Background, above: Background | undefined): boolean {
  return bg === 'paper' && (above === undefined || above === 'paper');
}

/**
 * Width the open section drawer takes off the page: from `sections.drawerPushFrom` the page
 * shrinks beside it so what is being edited stays in view; narrower, the drawer covers the page
 * (full width on phones) and the page keeps the whole window.
 */
export function drawerInset(windowWidth: number, open: boolean): number {
  return open && windowWidth >= sections.drawerPushFrom ? sections.drawerWidth : 0;
}

function textOf(defaults: SectionDefaults, row: SectionRow | null, lang: SectionLang, field: Field): string {
  const saved = row?.texts[lang]?.[field];
  return typeof saved === 'string' ? saved.trim() : (defaults.texts[lang][field] ?? '');
}

export function resolveSection(defaults: SectionDefaults, row: SectionRow | null, lang: SectionLang): ResolvedSection {
  const photos = row?.photos ?? defaults.photos;
  const wanted = row?.bg ?? defaults.bg;
  const bg: Background = wanted === 'photo' && photos.length === 0 ? 'ink' : wanted;
  const text = textOf(defaults, row, lang, 'text');
  return {
    label: textOf(defaults, row, lang, 'label'),
    title: textOf(defaults, row, lang, 'title'),
    accent: textOf(defaults, row, lang, 'accent'),
    text,
    paragraphs: paragraphsOf(text),
    cols: row?.cols ?? defaults.cols,
    bg,
    tone: toneOf(bg),
    photos,
    bgPhoto: bg === 'photo' ? photos[0] : null,
    edited: !!row,
  };
}

/** The editor's starting point: the saved row over the defaults, for both languages. */
export function valueOf(defaults: SectionDefaults, row: SectionRow | null): SectionValue {
  const texts = {} as SectionValue['texts'];
  for (const lang of SECTION_LANGS) {
    texts[lang] = { label: '', title: '', accent: '', text: '' };
    for (const f of FIELDS) texts[lang][f] = textOf(defaults, row, lang, f);
  }
  return { texts, cols: row?.cols ?? defaults.cols, bg: row?.bg ?? defaults.bg, photos: [...(row?.photos ?? defaults.photos)] };
}

const samePhotos = (a: SectionPhoto[], b: SectionPhoto[]) =>
  a.length === b.length && a.every((p, i) => p.path === b[i].path && p.x === b[i].x && p.y === b[i].y);

/** The row to save: only what differs from the defaults (so later copy fixes still reach the rest). */
export function savePayload(defaults: SectionDefaults, v: SectionValue): Omit<SectionRow, 'address'> {
  const texts: SectionRow['texts'] = {};
  for (const lang of SECTION_LANGS) {
    for (const f of FIELDS) {
      const value = v.texts[lang][f].trim();
      if (value !== (defaults.texts[lang][f] ?? '')) texts[lang] = { ...texts[lang], [f]: value };
    }
  }
  return {
    texts,
    cols: v.cols === defaults.cols ? null : v.cols,
    bg: v.bg === defaults.bg ? null : v.bg,
    photos: samePhotos(v.photos, defaults.photos) ? null : v.photos,
  };
}

const isPct = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100;

/** A row from the API or the local cache, cleaned: anything unexpected falls back to the default. */
export function parseSectionRow(raw: unknown): SectionRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.address !== 'string' || !r.address) return null;
  const texts: SectionRow['texts'] = {};
  if (r.texts && typeof r.texts === 'object') {
    for (const lang of SECTION_LANGS) {
      const t = (r.texts as Record<string, unknown>)[lang];
      if (!t || typeof t !== 'object') continue;
      for (const f of FIELDS) {
        const value = (t as Record<string, unknown>)[f];
        if (typeof value === 'string') texts[lang] = { ...texts[lang], [f]: value };
      }
    }
  }
  const photos = Array.isArray(r.photos)
    ? r.photos
        .filter((p): p is SectionPhoto => !!p && typeof p === 'object' && typeof p.path === 'string' && !!p.path && isPct(p.x) && isPct(p.y))
        .slice(0, maxPhotosOf(r.address))
        .map(({ path, x, y }) => ({ path, x, y }))
    : null;
  return {
    address: r.address,
    texts,
    cols: r.cols === 1 || r.cols === 2 ? r.cols : null,
    bg: (BACKGROUNDS as readonly unknown[]).includes(r.bg) ? (r.bg as Background) : null,
    photos,
  };
}
