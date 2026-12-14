import type { TFunction } from 'i18next';

import { gearItems } from './presentation';

/**
 * "Què cal portar" catalog: stable keys grouped by activity, labels in i18n
 * (`events.gearCatalog.items.<key>`). events.gear stores one item per line: a catalog item as
 * `@<key>` (shown in the reader's language), anything else as the organizer typed it.
 */
export const GEAR_GROUPS = [
  { key: 'clothing', items: ['hikingBoots', 'trailShoes', 'windbreaker', 'rainJacket', 'fleece', 'gloves', 'hat'] },
  { key: 'pack', items: ['backpack', 'hydrationPack', 'water', 'food', 'gels'] },
  { key: 'safety', items: ['headlamp', 'firstAid', 'sunscreen', 'sunglasses', 'thermalBlanket'] },
  { key: 'technical', items: ['helmet', 'harness', 'ropes', 'slings', 'crampons', 'iceAxe', 'snowshoes', 'poles'] },
  { key: 'documents', items: ['idCard', 'federationCard'] },
] as const;

export type GearKey = (typeof GEAR_GROUPS)[number]['items'][number];

const KEYS: ReadonlySet<string> = new Set(GEAR_GROUPS.flatMap((g) => g.items));

export const gearToken = (key: GearKey | string) => `@${key}`;

export const isCatalogToken = (token: string) => token.startsWith('@') && KEYS.has(token.slice(1));

/** The label to show: the localized name of a catalog item, or the custom text as typed. */
export function gearLabel(token: string, t: TFunction): string {
  return isCatalogToken(token) ? t(`events.gearCatalog.items.${token.slice(1)}`) : token;
}

/** Stored text → items, in order. Older free text (lines, or one comma list) becomes custom items. */
export const parseGear = (text: string): string[] => gearItems(text);

export const serializeGear = (items: string[]): string => items.join('\n');

/** Picks an item (appended, so the list keeps the pick order) or unpicks it. */
export function toggleGear(items: string[], token: string): string[] {
  return items.includes(token) ? items.filter((i) => i !== token) : [...items, token];
}

/** Adds a custom item: one line, trimmed, not blank, not already there (case-insensitive). */
export function addCustomGear(items: string[], text: string): string[] {
  const item = text.replace(/\s+/g, ' ').trim();
  if (!item || items.some((i) => i.toLowerCase() === item.toLowerCase())) return items;
  return [...items, item];
}
