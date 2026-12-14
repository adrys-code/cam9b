import { fitStatValueSize } from '../StatsStrip';

const outing = ['12 des.', 'Moderada', '11 km', '+800 m', '9h'];

describe('fitStatValueSize', () => {
  it('shrinks the value so the longest word fits its cell (5 stats on a laptop)', () => {
    const size = fitStatValueSize({ values: outing, viewport: 1280, base: 52, pad: 26 });
    const cell = 1280 / 5 - 2 * 26;
    expect(size * 'MODERADA'.length * 0.62).toBeLessThanOrEqual(cell);
  });

  it('keeps the base size when everything fits', () => {
    expect(fitStatValueSize({ values: ['9h', '11 km'], viewport: 2000, base: 52, pad: 32 })).toBe(52);
  });

  it('uses the per-row count when cells wrap on a phone', () => {
    const size = fitStatValueSize({ values: outing, viewport: 390, base: 34, pad: 20 });
    const cell = 390 / 2 - 2 * 20;
    expect(size * 'MODERADA'.length * 0.62).toBeLessThanOrEqual(cell);
    expect(size).toBeGreaterThanOrEqual(24);
  });

  it('fits three slim cells per row on a phone when the cell min is 120 (detail-page strip)', () => {
    const size = fitStatValueSize({ values: outing, viewport: 390, base: 24, pad: 14, cellMin: 120 });
    const cell = 390 / 3 - 2 * 14;
    expect(size).toBeLessThanOrEqual(24);
    expect(size * '+800'.length * 0.62).toBeLessThanOrEqual(cell);
  });

  it('returns the base before hydration (viewport 0)', () => {
    expect(fitStatValueSize({ values: outing, viewport: 0, base: 34, pad: 20 })).toBe(34);
  });
});
