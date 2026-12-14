import AsyncStorage from '@react-native-async-storage/async-storage';
import i18next from 'i18next';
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

describe('language after hydration', () => {
  const { languageAfterHydration } = require('../index');
  it('uses the stored choice when there is one', () => {
    expect(languageAfterHydration('web', 'es', 'ca')).toBe('es');
    expect(languageAfterHydration('android', 'ca', 'es')).toBe('ca');
  });
  it('on web defaults first-time visitors to Catalan whatever the browser says', () => {
    expect(languageAfterHydration('web', null, 'es')).toBe('ca');
  });
  it('on native falls back to the device language', () => {
    expect(languageAfterHydration('android', null, 'es')).toBe('es');
  });
});

describe('applyStartupLanguage', () => {
  const i18n = require('../index');
  beforeEach(() => AsyncStorage.clear());

  // Order matters: once a language has been chosen in this module, startup no longer applies.
  it('applies the stored language', async () => {
    i18n.initI18n('ca');
    await AsyncStorage.setItem(i18n.LANGUAGE_STORAGE_KEY, 'es');
    await i18n.applyStartupLanguage('web', 'ca');
    expect(i18next.language).toBe('es');
  });

  it('never overrides a language set meanwhile (profile or picker)', async () => {
    i18n.initI18n('ca');
    await AsyncStorage.setItem(i18n.LANGUAGE_STORAGE_KEY, 'es');
    const startup = i18n.applyStartupLanguage('web', 'ca');
    await i18n.setLanguage('ca');
    await startup;
    expect(i18next.language).toBe('ca');
  });
});

describe('setLanguage', () => {
  it('remembers the language for the next visit', async () => {
      const i18n = require('../index');
    await i18n.setLanguage('es');
    expect(await AsyncStorage.getItem(i18n.LANGUAGE_STORAGE_KEY)).toBe('es');
    expect(await i18n.loadStoredLanguage()).toBe('es');
  });

  it('does not re-render the app when the language is already the one asked for', async () => {
    const i18n = require('../index');
    await i18n.setLanguage('ca');
    const changed = jest.fn();
    i18next.on('languageChanged', changed);
    await i18n.setLanguage('ca');
    i18next.off('languageChanged', changed);
    expect(changed).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(i18n.LANGUAGE_STORAGE_KEY)).toBe('ca');
  });
});
