/**
 * All money is stored as integer kobo (₦1 = 100 kobo). Never use floating-point naira
 * for arithmetic; convert only at the edges (input parsing and display).
 */
export type Kobo = number;

export function assertKobo(value: number, label = 'amount'): Kobo {
  if (!Number.isSafeInteger(value)) throw new Error(`${label} must be a whole number of kobo`);
  return value;
}

/** Parse a naira string such as "1,500.50" into kobo. Returns null for empty or invalid input. */
export function nairaToKobo(input: string | number | null | undefined): Kobo | null {
  if (input === null || input === undefined) return null;
  const text = String(input).replace(/[₦,\s]/g, '');
  if (text === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const [whole, frac = ''] = text.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

export function koboToNairaString(kobo: Kobo): string {
  const sign = kobo < 0 ? '-' : '';
  const abs = Math.abs(kobo);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  return `${sign}${whole}${frac ? '.' + String(frac).padStart(2, '0') : ''}`;
}

const nf = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatNaira(kobo: Kobo | null | undefined): string {
  if (kobo === null || kobo === undefined) return 'Not set';
  const sign = kobo < 0 ? '-' : '';
  const abs = Math.abs(kobo);
  return `${sign}₦${abs % 100 === 0 ? nf.format(abs / 100) : nf2.format(abs / 100)}`;
}

/** Multiply an integer kobo price by a rational quantity expressed as numerator/denominator, rounding half up. */
export function mulRound(unitKobo: Kobo, numerator: number, denominator = 1): Kobo {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator <= 0) {
    throw new Error('Quantities must be whole numbers');
  }
  const product = unitKobo * numerator;
  return Math.floor((product + Math.floor(denominator / 2)) / denominator);
}

/** Percentage expressed in basis points (1% = 100 bp) to avoid fractional percentages. */
export function percentOf(kobo: Kobo, basisPoints: number): Kobo {
  return mulRound(kobo, basisPoints, 10_000);
}
