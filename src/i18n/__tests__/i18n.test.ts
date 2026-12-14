import ca from '../ca.json';
import es from '../es.json';
import { initI18n, resolveLocale } from '../index';

function flatten(obj: Record<string, unknown>, prefix = ''): Record<string, unknown> {
  return Object.entries(obj).reduce<Record<string, unknown>>((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') Object.assign(acc, flatten(v as Record<string, unknown>, key));
    else acc[key] = v;
    return acc;
  }, {});
}

describe('resolveLocale', () => {
  it('uses Spanish when the device prefers Spanish', () => {
    expect(resolveLocale(['es-ES'])).toBe('es');
  });
  it('uses the first supported locale', () => {
    expect(resolveLocale(['ca-ES', 'es-ES'])).toBe('ca');
  });
  it('falls back to Catalan for unsupported locales', () => {
    expect(resolveLocale(['en-GB'])).toBe('ca');
    expect(resolveLocale([])).toBe('ca');
  });
});

describe('initI18n', () => {
  it('translates in the requested language', () => {
    const i = initI18n('es');
    expect(i.t('common.appName')).toBe('CAM 9B');
  });
});

describe('translation files', () => {
  it('have the same keys in ca and es', () => {
    expect(Object.keys(flatten(ca)).sort()).toEqual(Object.keys(flatten(es)).sort());
  });
});

describe('startup language', () => {
  const { startupLanguage } = require('../index');
  it('on web renders first in the static-HTML language so hydration matches', () => {
    expect(startupLanguage('web', ['es-ES'])).toBe('ca');
  });
  it('on native uses the device language straight away', () => {
    expect(startupLanguage('android', ['es-ES'])).toBe('es');
  });
});
