import { initI18n } from '@/i18n';

import { addCustomGear, catalogKeyOf, GEAR_GROUPS, gearLabel, gearToken, isCatalogToken, parseGear, serializeGear, sortedGearKeys, sortGearByLabel, toggleGear } from '../gearCatalog';

const tFor = (lang: 'ca' | 'es') => {
  const i = initI18n(lang);
  return i.t.bind(i);
};

describe('gear catalog', () => {
  it('has stable keys grouped by activity, each with a ca and es label', () => {
    expect(GEAR_GROUPS.map((g) => g.key)).toEqual(['mountaineering', 'hiking', 'climbing', 'safety', 'food', 'other']);
    const ca = tFor('ca');
    expect(GEAR_GROUPS.map((g) => ca(`events.gearCatalog.groups.${g.key}`))).toEqual(['Alpinisme', 'Senderisme', 'Escalada', 'Seguretat', 'Menjar', 'Altres']);
    const keys = GEAR_GROUPS.flatMap((g) => g.items);
    expect(new Set(keys).size).toBe(keys.length);
    for (const lang of ['ca', 'es'] as const) {
      const t = tFor(lang);
      for (const g of GEAR_GROUPS) expect(t(`events.gearCatalog.groups.${g.key}`)).not.toMatch(/^events\./);
      for (const k of keys) expect(gearLabel(gearToken(k), t)).not.toMatch(/^events\./);
    }
  });

  it("covers the owner's outing list, merged with the existing keys (no duplicates)", () => {
    const keys = GEAR_GROUPS.flatMap((g) => g.items) as readonly string[];
    // Existing keys stay (stored outings use them).
    for (const k of ['hikingBoots', 'trailShoes', 'windbreaker', 'rainJacket', 'fleece', 'gloves', 'hat', 'backpack', 'hydrationPack',
      'water', 'food', 'gels', 'headlamp', 'firstAid', 'sunscreen', 'sunglasses', 'thermalBlanket', 'helmet', 'harness', 'ropes',
      'slings', 'crampons', 'iceAxe', 'snowshoes', 'poles', 'idCard', 'federationCard']) {
      expect(keys).toContain(k);
    }
    const ca = tFor('ca');
    const labels = keys.map((k) => gearLabel(gearToken(k), ca));
    for (const l of ['Motxilla', 'Sac de dormir', 'Paravents', 'Jaqueta de plomes', 'Roba tèrmica', 'Polar',
      'Guants', 'Braga de coll', 'Gorro', 'Mitjons gruixuts', 'Botes', 'Ulleres de sol', 'Casc', 'Piolet',
      'Crampons', 'Polaines', 'Bastons', 'Aigua', 'Farmaciola', 'Menjar', 'Frontal']) {
      expect(labels).toContain(l);
    }
    expect(labels).not.toContain('Tallavents');
    // One item per thing: an anorak is the down jacket, winter gloves are gloves, a sun hat is a cap.
    for (const l of ['Anorac', "Guants d'hivern", 'Barret']) expect(labels).not.toContain(l);
  });

  it('labels each catalog item as one single item: no quantities, sizes, bundles or alternatives', () => {
    const keys = GEAR_GROUPS.flatMap((g) => g.items);
    for (const lang of ['ca', 'es'] as const) {
      const t = tFor(lang);
      for (const k of keys) {
        const label = gearLabel(gearToken(k), t);
        expect({ k, label }).toEqual({ k, label: expect.not.stringMatching(/\d|\bparells?\b|\bpares?\b|\(|\/| o | i | y |…/) });
      }
    }
    expect(gearLabel('@thickSocks', tFor('ca'))).toBe('Mitjons gruixuts');
    expect(gearLabel('@thickSocks', tFor('es'))).toBe('Calcetines gruesos');
    initI18n('ca');
  });

  it("sorts a group's items alphabetically by the reader's language, keeping the keys", () => {
    const clothing = GEAR_GROUPS.find((g) => g.key === 'hiking')!.items;
    const ca = tFor('ca');
    const caLabels = sortedGearKeys(clothing, ca, 'ca').map((k) => gearLabel(gearToken(k), ca));
    expect(caLabels).toEqual([...caLabels].sort((a, b) => a.localeCompare(b, 'ca')));
    expect(caLabels.slice(0, 4)).toEqual(['Bastons', 'Botes', 'Gorra', 'Impermeable']);
    const es = tFor('es');
    const esKeys = sortedGearKeys(clothing, es, 'es');
    expect(esKeys.map((k) => gearLabel(gearToken(k), es)).slice(0, 4)).toEqual(['Bastones', 'Botas', 'Calcetines gruesos', 'Cortavientos']);
    expect([...esKeys].sort()).toEqual([...clothing].sort());
    initI18n('ca');
  });

  it('sorts a gear list by label (catalog and custom text together, accents ignored)', () => {
    const ca = tFor('ca');
    expect(sortGearByLabel(['@water', 'corda pròpia', '@headlamp', 'Èquip extra', '@helmet'], ca, 'ca')).toEqual([
      '@water', '@helmet', 'corda pròpia', 'Èquip extra', '@headlamp',
    ]);
  });

  it('splits former alternatives into their own items, each in its group', () => {
    const groupOf = (k: string) => GEAR_GROUPS.find((g) => (g.items as readonly string[]).includes(k))?.key;
    const split = [
      ['sleepingBagLiner', 'other', 'Sac de llençol', 'Saco sábana'],
      ['lanyards', 'climbing', 'Ferms', 'Cabos de anclaje'],
    ] as const;
    for (const [k, group, caLabel, esLabel] of split) {
      expect(groupOf(k)).toBe(group);
      expect(gearLabel(gearToken(k), tFor('ca'))).toBe(caLabel);
      expect(gearLabel(gearToken(k), tFor('es'))).toBe(esLabel);
    }
    initI18n('ca');
  });

  it('gives the catalog key of a token, or null for custom text', () => {
    expect(catalogKeyOf('@iceAxe')).toBe('iceAxe');
    expect(catalogKeyOf('@nope')).toBeNull();
    expect(catalogKeyOf('Piolet')).toBeNull();
  });

  it('reads retired keys as the item that replaced them (stored outings and inventory keep working)', () => {
    expect(catalogKeyOf('@anorak')).toBe('downJacket');
    expect(catalogKeyOf('@winterGloves')).toBe('gloves');
    expect(catalogKeyOf('@sunHat')).toBe('hat');
    expect(isCatalogToken('@anorak')).toBe(true);
    expect(gearLabel('@anorak', tFor('ca'))).toBe('Jaqueta de plomes');
    // Loading a stored list turns them into the current key, once.
    expect(parseGear('@anorak\n@downJacket\n@winterGloves\nCorda')).toEqual(['@downJacket', '@gloves', 'Corda']);
    initI18n('ca');
  });

  it('stores catalog items as @key and renders them in the UI language; custom text stays as typed', () => {
    expect(gearToken('headlamp')).toBe('@headlamp');
    expect(isCatalogToken('@headlamp')).toBe(true);
    expect(isCatalogToken('@nope')).toBe(false);
    expect(isCatalogToken('Frontal')).toBe(false);
    const ca = tFor('ca');
    expect(gearLabel('@headlamp', ca)).toBe('Frontal');
    expect(gearLabel('@water', ca)).toBe('Aigua');
    expect(gearLabel('Corda pròpia', ca)).toBe('Corda pròpia');
    expect(gearLabel('@nope', ca)).toBe('@nope');
    const es = tFor('es');
    expect(gearLabel('@headlamp', es)).toBe('Frontal');
    expect(gearLabel('@water', es)).toBe('Agua');
    expect(gearLabel('@hikingBoots', es)).toBe('Botas');
    initI18n('ca');
  });

  it('toggles an item: picking appends (keeps the pick order), picking again removes', () => {
    let v = toggleGear([], '@helmet');
    v = toggleGear(v, '@headlamp');
    v = toggleGear(v, '@harness');
    expect(v).toEqual(['@helmet', '@headlamp', '@harness']);
    expect(toggleGear(v, '@headlamp')).toEqual(['@helmet', '@harness']);
  });

  it('adds trimmed custom items once, ignoring blanks and duplicates', () => {
    expect(addCustomGear(['@helmet'], '  Corda pròpia ')).toEqual(['@helmet', 'Corda pròpia']);
    expect(addCustomGear(['Corda pròpia'], 'corda PRÒPIA')).toEqual(['Corda pròpia']);
    expect(addCustomGear(['@helmet'], '   ')).toEqual(['@helmet']);
    expect(addCustomGear([], 'Dues\nlínies')).toEqual(['Dues línies']);
  });

  it('round-trips: one item per line; legacy free text loads as custom items', () => {
    expect(serializeGear(['@helmet', 'Corda pròpia'])).toBe('@helmet\nCorda pròpia');
    expect(parseGear('@helmet\nCorda pròpia')).toEqual(['@helmet', 'Corda pròpia']);
    expect(parseGear('Crampons\n\n  Piolet ')).toEqual(['Crampons', 'Piolet']);
    expect(parseGear('Crampons, piolet')).toEqual(['Crampons', 'piolet']);
    expect(parseGear('')).toEqual([]);
  });
});
