import type { TFunction } from 'i18next';

import { gearItems } from './presentation';

/**
 * "Què cal portar" catalog: stable keys grouped by activity, labels in i18n
 * (`events.gearCatalog.items.<key>`). events.gear stores one item per line: a catalog item as
 * `@<key>` (shown in the reader's language), anything else as the organizer typed it.
 */
// Keys are stored in events.gear and gear_items.catalog_key: never rename one, only add. Labels are
// single items (no quantities or "X o Y"); the UI sorts them alphabetically in the reader's language.
export const GEAR_GROUPS = [
  {
    key: 'clothing',
    items: ['hikingBoots', 'trailShoes', 'thickSocks', 'thermalLayer', 'fleece', 'windbreaker', 'downJacket', 'anorak', 'rainJacket', 'gloves', 'winterGloves', 'neckGaiter', 'beanie', 'hat', 'sunHat'],
  },
  { key: 'pack', items: ['backpack', 'hydrationPack', 'sleepingBag', 'sleepingBagLiner'] },
  { key: 'foodWater', items: ['water', 'food', 'gels'] },
  { key: 'safety', items: ['headlamp', 'firstAid', 'sunscreen', 'sunglasses', 'thermalBlanket'] },
  { key: 'technical', items: ['helmet', 'harness', 'ropes', 'slings', 'lanyards', 'iceAxe', 'crampons', 'gaiters', 'snowshoes', 'poles'] },
  { key: 'documents', items: ['idCard', 'federationCard'] },
] as const;

export type GearKey = (typeof GEAR_GROUPS)[number]['items'][number];

const KEYS: ReadonlySet<string> = new Set(GEAR_GROUPS.flatMap((g) => g.items));

export const gearToken = (key: GearKey | string) => `@${key}`;

export const isCatalogToken = (token: string) => token.startsWith('@') && KEYS.has(token.slice(1));

/** "@iceAxe" → "iceAxe"; null for custom text or an unknown key. */
export const catalogKeyOf = (token: string): GearKey | null => (isCatalogToken(token) ? (token.slice(1) as GearKey) : null);

/** The label to show: the localized name of a catalog item, or the custom text as typed. */
export function gearLabel(token: string, t: TFunction): string {
  return isCatalogToken(token) ? t(`events.gearCatalog.items.${token.slice(1)}`) : token;
}

/** Alphabetical, in the reader's language (accents and case ignored). */
const compare = (lang: string) => (a: string, b: string) => a.localeCompare(b, lang, { sensitivity: 'base' });

/** A group's keys in alphabetical order of their labels in `lang` (picker chips, inventory options). */
export function sortedGearKeys<K extends string>(keys: readonly K[], t: TFunction, lang: string): K[] {
  const cmp = compare(lang);
  return [...keys].sort((a, b) => cmp(gearLabel(gearToken(a), t), gearLabel(gearToken(b), t)));
}

/** A stored gear list (catalog tokens and custom text) in alphabetical order of what the reader sees. */
export function sortGearByLabel(items: readonly string[], t: TFunction, lang: string): string[] {
  const cmp = compare(lang);
  return [...items].sort((a, b) => cmp(gearLabel(a, t), gearLabel(b, t)));
}

/** Stored text → items, in order. Older free text (lines, or one comma list) becomes custom items. */
export const parseGear = (text: string): string[] => gearItems(text);

export const serializeGear = (items: string[]): string => items.join('\n');

/** Picks an item (appended to the stored list; the page shows it sorted) or unpicks it. */
export function toggleGear(items: string[], token: string): string[] {
  return items.includes(token) ? items.filter((i) => i !== token) : [...items, token];
}

/** Adds a custom item: one line, trimmed, not blank, not already there (case-insensitive). */
export function addCustomGear(items: string[], text: string): string[] {
  const item = text.replace(/\s+/g, ' ').trim();
  if (!item || items.some((i) => i.toLowerCase() === item.toLowerCase())) return items;
  return [...items, item];
}
