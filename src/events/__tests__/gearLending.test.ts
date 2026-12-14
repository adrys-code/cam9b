import { lendingByKey, outingDays } from '../gearLending';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const item = (id: string, catalog_key: string | null) => ({ id, catalog_key });

describe('lendingByKey', () => {
  it('maps linked catalog keys to free units and a /material link for the outing dates', () => {
    expect(lendingByKey([item('g1', 'iceAxe'), item('g2', null), item('g3', 'crampons')], { g1: 7 }, { from: '2099-07-01', to: '2099-07-02' })).toEqual({
      iceAxe: { available: 7, href: '/material?item=g1&from=2099-07-01&to=2099-07-02' },
      crampons: { available: 0, href: '/material?item=g3&from=2099-07-01&to=2099-07-02' },
    });
  });
  it('ignores keys that are not in the catalog', () => {
    expect(lendingByKey([item('g1', 'unknownThing')], { g1: 2 }, { from: '2099-07-01', to: '2099-07-01' })).toEqual({});
  });
});

describe('outingDays', () => {
  it('is the Madrid start day to the end day (or the start day without an end)', () => {
    expect(outingDays('2099-07-01T06:00:00Z', null)).toEqual({ from: '2099-07-01', to: '2099-07-01' });
    expect(outingDays('2099-07-01T22:30:00Z', '2099-07-03T16:00:00Z')).toEqual({ from: '2099-07-02', to: '2099-07-03' });
  });
});
