import AsyncStorage from '@react-native-async-storage/async-storage';
import i18next, { type i18n } from 'i18next';
import { initReactI18next } from 'react-i18next';

import ca from './ca.json';
import es from './es.json';

export type Language = 'ca' | 'es';
export const LANGUAGES: Language[] = ['ca', 'es'];
export const LANGUAGE_STORAGE_KEY = 'cam9b.lang';
const DEFAULT_LANGUAGE: Language = 'ca';

export function resolveLocale(deviceLocales: string[]): Language {
  for (const tag of deviceLocales) {
    const base = tag.toLowerCase().split(/[-_]/)[0];
    if ((LANGUAGES as string[]).includes(base)) return base as Language;
  }
  return DEFAULT_LANGUAGE;
}

// Web pages are pre-rendered in the default language; the first client render must
// match that HTML, so web switches to the user's language only after mounting.
export function startupLanguage(os: string, deviceLocales: string[]): Language {
  return os === 'web' ? DEFAULT_LANGUAGE : resolveLocale(deviceLocales);
}

export function initI18n(locale: string = DEFAULT_LANGUAGE): i18n {
  const lng = resolveLocale([locale]);
  if (!i18next.isInitialized) {
    i18next.use(initReactI18next).init({
      resources: { ca: { translation: ca }, es: { translation: es } },
      lng,
      fallbackLng: DEFAULT_LANGUAGE,
      interpolation: { escapeValue: false },
      initAsync: false,
    });
  } else if (i18next.language !== lng) {
    i18next.changeLanguage(lng);
  }
  return i18next;
}

// Set once the language comes from the profile or the user's pick: the startup language
// (applied after hydration, possibly later) must not override it.
let chosen = false;

/** Switches the language and remembers it (localStorage on web) for the next visit. */
export async function setLanguage(lang: Language): Promise<void> {
  chosen = true;
  // changeLanguage re-renders every translated component even for the same language; the
  // profile is reloaded on each auth event (token refreshes included).
  if (i18next.language !== lang) await i18next.changeLanguage(lang);
  await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
}

export async function loadStoredLanguage(): Promise<Language | null> {
  const stored = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
  return stored === 'ca' || stored === 'es' ? stored : null;
}

/**
 * The language to switch to once the page is interactive: the last one used here, else Catalan
 * (the club's language) on web and the device language on native.
 */
export function languageAfterHydration(os: string, stored: Language | null, device: Language): Language {
  return stored ?? (os === 'web' ? DEFAULT_LANGUAGE : device);
}

/** Applies the remembered language at startup, unless the profile or the user set one first. */
export async function applyStartupLanguage(os: string, device: Language): Promise<void> {
  const stored = await loadStoredLanguage();
  if (chosen) return;
  initI18n(languageAfterHydration(os, stored, device));
}
