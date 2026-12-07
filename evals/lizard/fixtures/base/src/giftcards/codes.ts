/**
 * Put a gift card code in its canonical form: no surrounding whitespace, upper case.
 * Codes are printed in upper case, but buyers paste them with spaces or type them in
 * lower case.
 */
export function normalizeGiftCode(raw: string): string {
  return raw.trim().toUpperCase();
}
