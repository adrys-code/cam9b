// Catalogue paging (/material, /botiga): fixed pages so a filter never makes the footer jump.

/** About this many cards per page, rounded up to full rows. */
const CARDS_PER_PAGE = 12;
const ROWS_PER_PAGE = 15;

/** Items per catalogue page: whole rows of cards (about `cards`, 12 unless said), or 15 list rows. */
export function pageSize(view: 'cards' | 'list', columns: number, cards = CARDS_PER_PAGE): number {
  if (view === 'list') return ROWS_PER_PAGE;
  const cols = Math.max(1, columns);
  return cols * Math.ceil(cards / cols);
}

/** Page `page` (0-based, clamped to the pages there are) of `list`; always at least one page. */
export function pageOf<T>(list: T[], page: number, size: number): { items: T[]; page: number; pageCount: number } {
  const pageCount = Math.max(1, Math.ceil(list.length / size));
  const p = Math.min(Math.max(page, 0), pageCount - 1);
  return { items: list.slice(p * size, (p + 1) * size), page: p, pageCount };
}
