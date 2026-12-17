import i18next from 'i18next';

import { initI18n } from '@/i18n';
import { FIELDS, LIMITS, SECTION_LANGS } from '../model';
import { defaultsOf, SECTIONS, sectionNameKey, type SectionAddress } from '../registry';

beforeAll(() => initI18n('ca'));

const addresses = Object.keys(SECTIONS) as SectionAddress[];

it('uses "<page>/<section>" addresses the database accepts', () => {
  for (const a of addresses) expect(a).toMatch(/^[a-z0-9-]+\/[a-z0-9-]+$/);
});

it('fits every default text, in both languages, within its limit', () => {
  for (const a of addresses) {
    const d = defaultsOf(a);
    for (const lang of SECTION_LANGS) for (const f of FIELDS) expect((d.texts[lang][f] ?? '').length).toBeLessThanOrEqual(LIMITS[f]);
  }
});

it('has a drawer name for every section in both languages', () => {
  for (const a of addresses) {
    for (const lng of SECTION_LANGS) expect(i18next.exists(sectionNameKey(a), { lng })).toBe(true);
  }
});

it('mirrors what the home shows today', () => {
  const about = defaultsOf('portada/qui-som');
  expect(about.texts.ca.label).toBe('(01) Qui som');
  expect((about.texts.ca.text ?? '').split('\n\n')).toHaveLength(2);
  expect(about).toMatchObject({ cols: 2, bg: 'paper' });
  expect(about.photos).toHaveLength(1);
  // The calendar preview shows no eyebrow today.
  expect(defaultsOf('portada/calendari').texts.ca.label).toBe('');
  expect(defaultsOf('portada/capcalera')).toMatchObject({ bg: 'photo', cols: 1 });
  expect(defaultsOf('portada/vine').bg).toBe('mustard');
  expect(defaultsOf('portada/vine').texts.es.title).toBe('Ven a una salida.');
});

it('gives every page the same header: a photo band with a photo and no eyebrow', () => {
  const headers = addresses.filter((a) => a.endsWith('/capcalera') && a !== 'portada/capcalera');
  expect(headers.length).toBeGreaterThanOrEqual(4);
  for (const a of headers) {
    const d = defaultsOf(a);
    expect({ a, bg: d.bg, cols: d.cols }).toEqual({ a, bg: 'photo', cols: 1 });
    expect(d.photos.length).toBeGreaterThan(0);
    expect(d.texts.ca.label ?? '').toBe('');
  }
});
