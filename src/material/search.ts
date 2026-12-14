/** Lower case without accents, so "socia" finds "Sòcia" and "CASC" finds "Casc". */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/** Whether `text` contains `query` (both folded); an empty query matches everything. */
export function matches(text: string, query: string): boolean {
  const q = fold(query.trim());
  return !q || fold(text).includes(q);
}
