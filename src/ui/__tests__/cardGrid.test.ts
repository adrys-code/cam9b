import { gridColumns, rowsOf } from '@/ui/cardGrid';

describe('gridColumns', () => {
  // Screen pads 24 px each side; 160 px minimum card and 16 px gap.
  it('fits four cards in the standard 720 px column on desktop', () => {
    expect(gridColumns(1440, 720, 160)).toBe(4);
  });
  it('drops to three on mid widths', () => {
    expect(gridColumns(600, 720, 160)).toBe(3);
  });
  it('keeps two on phones and before hydration (width 0)', () => {
    expect(gridColumns(390, 720, 160)).toBe(2);
    expect(gridColumns(0, 720, 160)).toBe(2);
  });
});

describe('rowsOf', () => {
  it('splits a list into rows of n, the last one partial', () => {
    expect(rowsOf([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(rowsOf([], 4)).toEqual([]);
  });
});
