import { pageOf, pageSize } from '../paging';

describe('paging', () => {
  it('sizes a page of cards to full rows of about 12, and a list page to 15 rows', () => {
    expect(pageSize('cards', 2)).toBe(12);
    expect(pageSize('cards', 3)).toBe(12);
    expect(pageSize('cards', 4)).toBe(12);
    expect(pageSize('cards', 5)).toBe(15);
    expect(pageSize('cards', 7)).toBe(14);
    expect(pageSize('list', 5)).toBe(15);
  });

  it('takes another size of page in cards (the shop: about 8)', () => {
    expect(pageSize('cards', 4, 8)).toBe(8);
    expect(pageSize('cards', 3, 8)).toBe(9);
    expect(pageSize('cards', 2, 8)).toBe(8);
    expect(pageSize('cards', 5, 8)).toBe(10);
  });

  it('cuts the list into pages, keeping the page within range', () => {
    const list = Array.from({ length: 27 }, (_, i) => i);
    expect(pageOf(list, 0, 12)).toEqual({ items: list.slice(0, 12), page: 0, pageCount: 3 });
    expect(pageOf(list, 2, 12)).toEqual({ items: list.slice(24), page: 2, pageCount: 3 });
    // Past the end (fewer items now, bigger pages): the last page.
    expect(pageOf(list, 9, 12).page).toBe(2);
    expect(pageOf(list, -1, 12).page).toBe(0);
    // Nothing to show is still one (empty) page.
    expect(pageOf([], 0, 12)).toEqual({ items: [], page: 0, pageCount: 1 });
  });
});
