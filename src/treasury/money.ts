/**
 * Treasury money helpers. Amounts are integer cents everywhere; euros only exist as text in the
 * form fields and on screen. (`formatEuros` in the fees module drops the decimals and does not
 * handle negatives, which balances need.)
 */

/** Largest amount the integer `amount_cents` column holds, rounded down to a readable limit. */
export const MAX_CENTS = 2_000_000_000;

const MINUS = '−';

function group(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** 123456 → "1.234,56 €", -150 → "−1,50 €"; `sign` adds "+" to positive amounts. */
export function formatCents(cents: number, opts: { sign?: boolean } = {}): string {
  const abs = Math.abs(Math.trunc(cents));
  const text = `${group(Math.floor(abs / 100))},${String(abs % 100).padStart(2, '0')} €`;
  if (cents < 0) return `${MINUS}${text}`;
  if (opts.sign && cents > 0) return `+${text}`;
  return text;
}

/**
 * "500", "35,5", "12.50", "1.234,56", "1.000" (a thousand) → cents. null when it is not an amount
 * with at most two decimals, or is negative without `allowNegative`. Works on the digits as text,
 * so "0,29" is 29 cents, not 28.999….
 */
export function parseEuros(input: string, opts: { allowNegative?: boolean } = {}): number | null {
  let s = input.trim().replace(/\s*€$/, '').trim();
  let negative = false;
  if (s.startsWith('-') || s.startsWith(MINUS)) {
    if (!opts.allowNegative) return null;
    negative = true;
    s = s.slice(1).trim();
  }
  let whole: string;
  let decimals = '';
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s) || /^\d+,\d{1,2}$/.test(s)) {
    // "1.234,56" or "35,5": comma decimals, dots group thousands.
    [whole, decimals] = s.split(',');
    whole = whole.replace(/\./g, '');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    // "1.000" or "12.345.678": dots group thousands.
    whole = s.replace(/\./g, '');
  } else if (/^\d+(\.\d{1,2})?$/.test(s)) {
    // "500" or "12.50": a dot as decimal point.
    [whole, decimals = ''] = s.split('.');
  } else {
    return null;
  }
  const cents = Number(whole) * 100 + Number(decimals.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents > MAX_CENTS) return null;
  return negative ? -cents : cents;
}

/** An entry's effect on the balance: income adds, expenses subtract. */
export function signedCents(e: { kind: 'income' | 'expense'; amountCents: number }): number {
  return e.kind === 'income' ? e.amountCents : -e.amountCents;
}

/** Cents → the text a form field starts with: "120,50", "-5,00" (no thousands dots). */
export function centsToInput(cents: number): string {
  const abs = Math.abs(cents);
  return `${cents < 0 ? '-' : ''}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}
