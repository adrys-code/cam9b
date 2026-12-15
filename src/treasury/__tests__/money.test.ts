import { centsToInput, formatCents, parseEuros, signedCents } from '../money';

describe('formatCents', () => {
  it('always shows two decimals with a comma', () => {
    expect(formatCents(50000)).toBe('500,00 €');
    expect(formatCents(3550)).toBe('35,50 €');
    expect(formatCents(5)).toBe('0,05 €');
    expect(formatCents(0)).toBe('0,00 €');
  });
  it('groups thousands with a dot', () => {
    expect(formatCents(123456)).toBe('1.234,56 €');
    expect(formatCents(100000000)).toBe('1.000.000,00 €');
  });
  it('formats negative balances with a real minus sign', () => {
    expect(formatCents(-150)).toBe('−1,50 €');
    expect(formatCents(-123456)).toBe('−1.234,56 €');
  });
  it('can force a sign for cash-flow amounts', () => {
    expect(formatCents(2500, { sign: true })).toBe('+25,00 €');
    expect(formatCents(-2500, { sign: true })).toBe('−25,00 €');
    expect(formatCents(0, { sign: true })).toBe('0,00 €');
  });
});

describe('parseEuros', () => {
  it('reads whole euros and decimals with comma or dot', () => {
    expect(parseEuros('500')).toBe(50000);
    expect(parseEuros('35,5')).toBe(3550);
    expect(parseEuros('35,50')).toBe(3550);
    expect(parseEuros('12.50')).toBe(1250);
    expect(parseEuros(' 7 ')).toBe(700);
    expect(parseEuros('500 €')).toBe(50000);
  });
  it('reads thousands separators', () => {
    expect(parseEuros('1.000')).toBe(100000);
    expect(parseEuros('1.234,56')).toBe(123456);
    expect(parseEuros('12.345.678')).toBe(1234567800);
  });
  it('never loses a cent to floating point', () => {
    expect(parseEuros('0,29')).toBe(29);
    expect(parseEuros('1,15')).toBe(115);
    expect(parseEuros('19,99')).toBe(1999);
  });
  it('rejects empty, non-numeric and over-precise input', () => {
    expect(parseEuros('')).toBeNull();
    expect(parseEuros('abc')).toBeNull();
    expect(parseEuros('1,234')).toBeNull();
    expect(parseEuros('1,2,3')).toBeNull();
    expect(parseEuros('1.2.3')).toBeNull();
    expect(parseEuros('1.000,5,0')).toBeNull();
  });
  it('rejects negatives unless asked (opening balances may be negative)', () => {
    expect(parseEuros('-20')).toBeNull();
    expect(parseEuros('-20', { allowNegative: true })).toBe(-2000);
    expect(parseEuros('−1.234,50', { allowNegative: true })).toBe(-123450);
  });
  it('rejects amounts beyond what the database column holds', () => {
    expect(parseEuros('30000000')).toBeNull();
  });
});

describe('signedCents', () => {
  it('adds income and subtracts expenses', () => {
    expect(signedCents({ kind: 'income', amountCents: 500 })).toBe(500);
    expect(signedCents({ kind: 'expense', amountCents: 500 })).toBe(-500);
  });
});

describe('centsToInput', () => {
  it('writes an amount the way the form reads it back', () => {
    expect(centsToInput(12050)).toBe('120,50');
    expect(centsToInput(100000)).toBe('1000,00');
    expect(centsToInput(-500)).toBe('-5,00');
    for (const c of [1, 29, 115, 123456, -987]) expect(parseEuros(centsToInput(c), { allowNegative: true })).toBe(c);
  });
});
