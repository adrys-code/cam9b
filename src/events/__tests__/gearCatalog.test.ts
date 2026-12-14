import { initI18n } from '@/i18n';

import { addCustomGear, GEAR_GROUPS, gearLabel, gearToken, isCatalogToken, parseGear, serializeGear, toggleGear } from '../gearCatalog';

const tFor = (lang: 'ca' | 'es') => {
  const i = initI18n(lang);
  return i.t.bind(i);
};

describe('gear catalog', () => {
  it('has stable keys grouped by activity, each with a ca and es label', () => {
    expect(GEAR_GROUPS.map((g) => g.key)).toEqual(['clothing', 'pack', 'safety', 'technical', 'documents']);
    const keys = GEAR_GROUPS.flatMap((g) => g.items);
    expect(new Set(keys).size).toBe(keys.length);
    for (const lang of ['ca', 'es'] as const) {
      const t = tFor(lang);
      for (const g of GEAR_GROUPS) expect(t(`events.gearCatalog.groups.${g.key}`)).not.toMatch(/^events\./);
      for (const k of keys) expect(gearLabel(gearToken(k), t)).not.toMatch(/^events\./);
    }
  });

  it('stores catalog items as @key and renders them in the UI language; custom text stays as typed', () => {
    expect(gearToken('headlamp')).toBe('@headlamp');
    expect(isCatalogToken('@headlamp')).toBe(true);
    expect(isCatalogToken('@nope')).toBe(false);
    expect(isCatalogToken('Frontal')).toBe(false);
    const ca = tFor('ca');
    expect(gearLabel('@headlamp', ca)).toBe('Frontal');
    expect(gearLabel('@water', ca)).toBe('Aigua (1,5 L)');
    expect(gearLabel('Corda pròpia', ca)).toBe('Corda pròpia');
    expect(gearLabel('@nope', ca)).toBe('@nope');
    const es = tFor('es');
    expect(gearLabel('@headlamp', es)).toBe('Frontal');
    expect(gearLabel('@water', es)).toBe('Agua (1,5 L)');
    expect(gearLabel('@hikingBoots', es)).toBe('Botas de montaña');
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
