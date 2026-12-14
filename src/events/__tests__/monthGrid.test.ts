import { buildMonthGrid } from '../monthGrid';

describe('buildMonthGrid', () => {
  it('lays out December 2026 Monday-first (Dec 1 is a Tuesday)', () => {
    const grid = buildMonthGrid(2026, 11);
    expect(grid[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(grid).toHaveLength(5);
    expect(grid[4]).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null]);
    grid.forEach((week) => expect(week).toHaveLength(7));
  });

  it('starts on Monday without padding when the 1st is a Monday (June 2026)', () => {
    const grid = buildMonthGrid(2026, 5);
    expect(grid[0][0]).toBe('2026-06-01');
    expect(grid.flat().filter(Boolean)).toHaveLength(30);
  });

  it('pads Sunday-first months to the last column (February 2026)', () => {
    const grid = buildMonthGrid(2026, 1);
    expect(grid[0]).toEqual([null, null, null, null, null, null, '2026-02-01']);
    expect(grid.flat().filter(Boolean)).toHaveLength(28);
  });
});
