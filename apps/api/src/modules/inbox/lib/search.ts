import { toLatinDigits } from "@ecom/shared";

/** Escapes LIKE/ILIKE wildcards so user input is matched literally (default escape char is backslash). */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export interface SearchPatterns {
  /** `%text%` for ILIKE on names / text. */
  text: string;
  /** `%digits%` for phone columns (Bangla digits and +880 handled), or null when the query has < 3 digits. */
  phone: string | null;
}

/** Builds ILIKE patterns from a free-text search box value. Returns null for blank input. */
export function searchPatterns(q: string | undefined | null): SearchPatterns | null {
  const trimmed = q?.trim();
  if (!trimmed) return null;
  const latin = toLatinDigits(trimmed);
  let digits = latin.replace(/\D/g, "");
  // Stored phones are "01XXXXXXXXX": drop a leading country code (880 / 88).
  if (digits.startsWith("880") && digits.length > 4) digits = digits.slice(2);
  return {
    text: `%${escapeLike(trimmed)}%`,
    phone: /^[\d\s+\-().]+$/.test(latin) && digits.length >= 3 ? `%${digits}%` : null,
  };
}
