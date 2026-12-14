const pad = (n: number) => String(n).padStart(2, '0');

/** Weeks (Monday-first) of a month as `YYYY-MM-DD` cells, `null` padding before the 1st and after the last day. */
export function buildMonthGrid(year: number, month0: number): (string | null)[][] {
  const days = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(year, month0, 1)).getUTCDay() + 6) % 7; // Monday = 0
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) cells.push(`${year}-${pad(month0 + 1)}-${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** The month after (`delta` = 1) or before (`delta` = -1) the given one. */
export function shiftMonth(year: number, month0: number, delta: number): { year: number; month0: number } {
  const n = year * 12 + month0 + delta;
  return { year: Math.floor(n / 12), month0: ((n % 12) + 12) % 12 };
}

/** First day of the month as `YYYY-MM-DD`. */
export function monthStart(year: number, month0: number): string {
  return `${year}-${pad(month0 + 1)}-01`;
}
