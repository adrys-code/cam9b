import type { TFunction } from 'i18next';

import { gearItems } from './presentation';

/**
 * "Què cal portar" catalog: stable keys grouped by activity, labels in i18n
 * (`events.gearCatalog.items.<key>`). events.gear stores one item per line: a catalog item as
 * `@<key>` (shown in the reader's language), anything else as the organizer typed it.
 */
// Keys are stored in events.gear and gear_items.catalog_key: never rename one. A key that is no
// longer offered goes to RETIRED (read as the item that replaced it), never just away. Labels are
// single items (no quantities or "X o Y"); the UI sorts them alphabetically in the reader's language.
export const GEAR_GROUPS = [
  { key: 'mountaineering', items: ['iceAxe', 'crampons', 'snowshoes', 'gaiters', 'downJacket', 'thermalLayer', 'gloves', 'beanie', 'neckGaiter'] },
  { key: 'hiking', items: ['hikingBoots', 'trailShoes', 'thickSocks', 'fleece', 'windbreaker', 'rainJacket', 'hat', 'backpack', 'hydrationPack', 'poles'] },
  { key: 'climbing', items: ['harness', 'helmet', 'ropes', 'slings', 'lanyards'] },
  { key: 'safety', items: ['headlamp', 'firstAid', 'sunscreen', 'sunglasses', 'thermalBlanket'] },
  { key: 'food', items: ['water', 'food', 'gels'] },
  { key: 'other', items: ['idCard', 'federationCard', 'sleepingBag', 'sleepingBagLiner'] },
] as const;

export type GearKey = (typeof GEAR_GROUPS)[number]['items'][number];

/** Keys no longer offered: the same thing as another item (an anorak is the down jacket…). */
const RETIRED: Readonly<Record<string, GearKey>> = { anorak: 'downJacket', winterGloves: 'gloves', sunHat: 'hat' };

const KEYS: ReadonlySet<string> = new Set(GEAR_GROUPS.flatMap((g) => g.items));

/** The current key for a stored one (retired keys → their replacement); null when unknown. */
const currentKey = (key: string): GearKey | null => (KEYS.has(key) ? (key as GearKey) : (RETIRED[key] ?? null));

export const gearToken = (key: GearKey | string) => `@${key}`;

export const isCatalogToken = (token: string) => token.startsWith('@') && currentKey(token.slice(1)) !== null;

/** "@iceAxe" → "iceAxe" ("@anorak" → "downJacket"); null for custom text or an unknown key. */
export const catalogKeyOf = (token: string): GearKey | null => (token.startsWith('@') ? currentKey(token.slice(1)) : null);

/** The label to show: the localized name of a catalog item, or the custom text as typed. */
export function gearLabel(token: string, t: TFunction): string {
  const key = catalogKeyOf(token);
  return key ? t(`events.gearCatalog.items.${key}`) : token;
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

export type GearGroupKey = (typeof GEAR_GROUPS)[number]['key'];

/**
 * A stored gear list as the picker shows it: the catalog groups in order (empty ones left out), each
 * alphabetical in the reader's language; custom text goes under "other".
 */
export function groupGear(items: readonly string[], t: TFunction, lang: string): { key: GearGroupKey; items: string[] }[] {
  const groupOf = (token: string): GearGroupKey => {
    const key = catalogKeyOf(token);
    return (key && GEAR_GROUPS.find((g) => (g.items as readonly string[]).includes(key))?.key) || 'other';
  };
  return GEAR_GROUPS.map((g) => ({ key: g.key, items: sortGearByLabel(items.filter((i) => groupOf(i) === g.key), t, lang) })).filter(
    (g) => g.items.length > 0,
  );
}

/**
 * Stored text → items, in order. Older free text (lines, or one comma list) becomes custom items;
 * a retired key becomes its replacement, once.
 */
export function parseGear(text: string): string[] {
  const items = gearItems(text).map((i) => {
    const key = catalogKeyOf(i);
    return key ? gearToken(key) : i;
  });
  return [...new Set(items)];
}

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
