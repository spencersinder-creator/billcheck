/**
 * Pricing settings. Change the default here, or override per environment
 * with LETTER_PRICE_CENTS (e.g. 1900 for $19). Explaining a bill and
 * showing flags is always free; only letters are paid.
 */
export const DEFAULT_LETTER_PRICE_CENTS = 2900;
export const CURRENCY = "usd";

export function letterPriceCents(): number {
  const raw = process.env.LETTER_PRICE_CENTS;
  const n = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(n) && n >= 50 ? n : DEFAULT_LETTER_PRICE_CENTS;
}

export function formatPrice(cents = letterPriceCents()): string {
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}
