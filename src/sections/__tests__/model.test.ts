import { sections } from '@/theme/tokens';
import {
  BACKGROUNDS,
  drawerInset,
  footerGap,
  LIMITS,
  MAX_PHOTOS,
  maxPhotosOf,
  paragraphsOf,
  parseSectionRow,
  resolveSection,
  ruleAfter,
  savePayload,
  sidePhotos,
  toneOf,
  valueOf,
  type SectionDefaults,
} from '../model';

const defaults: SectionDefaults = {
  texts: {
    ca: { label: '(01) Qui som', title: 'Un club', accent: 'de barri', text: 'Primer.\n\nSegon.' },
    es: { label: '(01) Quiénes somos', title: 'Un club', accent: 'de barrio', text: 'Primero.\n\nSegundo.' },
  },
  cols: 2,
  bg: 'paper',
  photos: [{ path: '/seed/about.jpg', x: 50, y: 50 }],
};

describe('resolveSection', () => {
  it('shows exactly the defaults when the section has no saved row', () => {
    const c = resolveSection(defaults, null, 'ca');
    expect(c).toMatchObject({ label: '(01) Qui som', title: 'Un club', accent: 'de barri', cols: 2, bg: 'paper', tone: 'paper', edited: false });
    expect(c.paragraphs).toEqual(['Primer.', 'Segon.']);
    expect(c.photos).toEqual(defaults.photos);
  });

  it('uses the language asked for', () => {
    expect(resolveSection(defaults, null, 'es').accent).toBe('de barrio');
  });

  it('overrides only the saved fields; missing keys keep the default copy', () => {
    const c = resolveSection(defaults, { address: 'portada/qui-som', texts: { ca: { title: 'Un altre club' } }, cols: null, bg: null, photos: null }, 'ca');
    expect(c.title).toBe('Un altre club');
    expect(c.accent).toBe('de barri');
    expect(c.cols).toBe(2);
    expect(c.edited).toBe(true);
    // The other language is untouched.
    expect(resolveSection(defaults, { address: 'portada/qui-som', texts: { ca: { title: 'X' } }, cols: null, bg: null, photos: null }, 'es').title).toBe('Un club');
  });

  it('hides a field the admin emptied on purpose', () => {
    const c = resolveSection(defaults, { address: 'a/b', texts: { ca: { label: '', text: '  ' } }, cols: null, bg: null, photos: null }, 'ca');
    expect(c.label).toBe('');
    expect(c.text).toBe('');
    expect(c.paragraphs).toEqual([]);
  });

  it('takes the saved layout, background and photos (an empty list means no photos)', () => {
    const c = resolveSection(defaults, { address: 'a/b', texts: {}, cols: 1, bg: 'ink', photos: [] }, 'ca');
    expect(c).toMatchObject({ cols: 1, bg: 'ink', tone: 'ink', photos: [] });
  });

  it('falls back to an ink band when the background is photo but there is no photo', () => {
    const c = resolveSection(defaults, { address: 'a/b', texts: {}, cols: null, bg: 'photo', photos: [] }, 'ca');
    expect(c.bg).toBe('ink');
    expect(c.bgPhoto).toBeNull();
  });

  it('uses the first photo as the background of a photo section', () => {
    const c = resolveSection(defaults, { address: 'a/b', texts: {}, cols: null, bg: 'photo', photos: null }, 'ca');
    expect(c.bgPhoto).toEqual(defaults.photos[0]);
    expect(c.tone).toBe('ink');
  });
});

describe('sidePhotos', () => {
  const p = (path: string) => ({ path, x: 50, y: 50 });
  it('shows the photos beside the text only with two columns', () => {
    expect(sidePhotos({ cols: 1, bg: 'paper', photos: [p('a')] })).toEqual([]);
    expect(sidePhotos({ cols: 2, bg: 'paper', photos: [p('a'), p('b')] })).toEqual([p('a'), p('b')]);
  });
  it('leaves out the background photo', () => {
    expect(sidePhotos({ cols: 2, bg: 'photo', photos: [p('a'), p('b')] })).toEqual([p('b')]);
    expect(sidePhotos({ cols: 2, bg: 'photo', photos: [p('a')] })).toEqual([]);
  });
});

describe('paragraphsOf', () => {
  it('splits on blank lines and trims', () => {
    expect(paragraphsOf(' A\nB \n\n\nC ')).toEqual(['A\nB', 'C']);
    expect(paragraphsOf('')).toEqual([]);
  });
});

describe('toneOf', () => {
  it('maps every background to a headline tone', () => {
    expect(BACKGROUNDS.map(toneOf)).toEqual(['paper', 'ink', 'mustard', 'ink']);
  });
});

describe('footerGap (never an ink band straight on the ink footer)', () => {
  it('adds a paper gap under the last section when it is ink or photo', () => {
    expect(footerGap('ink', true)).toBe(true);
    expect(footerGap('photo', true)).toBe(true);
  });
  it('adds nothing for paper or mustard, or for a section that is not the last', () => {
    expect(footerGap('paper', true)).toBe(false);
    expect(footerGap('mustard', true)).toBe(false);
    expect(footerGap('ink', false)).toBe(false);
  });
});

describe('ruleAfter (the content-width rule only separates two paper sections)', () => {
  it('draws it on paper under paper, or under a plain block of the page', () => {
    expect(ruleAfter('paper', 'paper')).toBe(true);
    expect(ruleAfter('paper', undefined)).toBe(true);
  });
  it('drops it under a coloured band (ink, photo or mustard): the band edge already separates them', () => {
    expect(ruleAfter('paper', 'ink')).toBe(false);
    expect(ruleAfter('paper', 'photo')).toBe(false);
    expect(ruleAfter('paper', 'mustard')).toBe(false);
  });
  it('never draws it on a coloured band', () => {
    expect(ruleAfter('ink', 'paper')).toBe(false);
    expect(ruleAfter('mustard', undefined)).toBe(false);
  });
});

describe('drawerInset (the open drawer pushes the page on wide screens)', () => {
  it('takes the drawer width off the page from the push breakpoint', () => {
    expect(drawerInset(1440, true)).toBe(sections.drawerWidth);
    expect(drawerInset(sections.drawerPushFrom, true)).toBe(sections.drawerWidth);
  });
  it('leaves the page alone with the drawer closed, or below the breakpoint (it overlays there)', () => {
    expect(drawerInset(1440, false)).toBe(0);
    expect(drawerInset(sections.drawerPushFrom - 1, true)).toBe(0);
    expect(drawerInset(390, true)).toBe(0);
  });
});

describe('valueOf / savePayload', () => {
  it('starts the editor from the defaults of both languages', () => {
    const v = valueOf(defaults, null);
    expect(v.texts.es.title).toBe('Un club');
    expect(v).toMatchObject({ cols: 2, bg: 'paper' });
  });

  it('starts from the saved row where there is one', () => {
    const v = valueOf(defaults, { address: 'a/b', texts: { es: { accent: '' } }, cols: 1, bg: null, photos: null });
    expect(v.texts.es.accent).toBe('');
    expect(v.texts.ca.accent).toBe('de barri');
    expect(v.cols).toBe(1);
    expect(v.bg).toBe('paper');
  });

  it('stores only what differs from the defaults, so later copy fixes still reach the rest', () => {
    const v = valueOf(defaults, null);
    v.texts.ca.title = 'Nou títol';
    v.texts.es.label = '';
    expect(savePayload(defaults, v)).toEqual({ texts: { ca: { title: 'Nou títol' }, es: { label: '' } }, cols: null, bg: null, photos: null });
  });

  it('stores layout, background and photos when they changed', () => {
    const v = valueOf(defaults, null);
    v.cols = 1;
    v.bg = 'mustard';
    v.photos = [];
    expect(savePayload(defaults, v)).toEqual({ texts: {}, cols: 1, bg: 'mustard', photos: [] });
  });

  it('treats a trimmed-equal text as unchanged', () => {
    const v = valueOf(defaults, null);
    v.texts.ca.title = ' Un club ';
    expect(savePayload(defaults, v).texts).toEqual({});
  });
});

describe('parseSectionRow', () => {
  it('keeps valid fields and drops anything unexpected', () => {
    const row = parseSectionRow({
      address: 'portada/vine',
      texts: { ca: { title: 'Hola', other: 'x', text: 3 }, fr: { title: 'no' } },
      cols: 2,
      bg: 'ink',
      photos: [{ path: 'u/a.jpg', x: 10, y: 20 }, { path: '', x: 1, y: 1 }, { path: 'b', x: 200, y: 1 }],
    });
    expect(row).toEqual({ address: 'portada/vine', texts: { ca: { title: 'Hola' } }, cols: 2, bg: 'ink', photos: [{ path: 'u/a.jpg', x: 10, y: 20 }] });
  });

  it('turns unknown layouts and backgrounds into defaults', () => {
    expect(parseSectionRow({ address: 'a/b', texts: null, cols: 3, bg: 'red', photos: 'x' })).toEqual({ address: 'a/b', texts: {}, cols: null, bg: null, photos: null });
  });

  it('refuses a row without an address', () => {
    expect(parseSectionRow({ texts: {} })).toBeNull();
    expect(parseSectionRow(null)).toBeNull();
  });
});

describe('limits', () => {
  it('allows at most three photos (six on the social-media grid) and has a limit for every field', () => {
    expect(MAX_PHOTOS).toBe(3);
    expect(maxPhotosOf('portada/vine')).toBe(3);
    expect(maxPhotosOf('portada/xarxes')).toBe(6);
    const six = Array.from({ length: 7 }, (_, i) => ({ path: `p${i}.jpg`, x: 50, y: 50 }));
    expect(parseSectionRow({ address: 'portada/xarxes', texts: {}, photos: six })?.photos).toHaveLength(6);
    expect(parseSectionRow({ address: 'portada/vine', texts: {}, photos: six })?.photos).toHaveLength(3);
    expect(Object.keys(LIMITS).sort()).toEqual(['accent', 'label', 'text', 'title']);
  });
});
