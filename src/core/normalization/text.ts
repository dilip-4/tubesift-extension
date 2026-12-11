// Zero-width characters that can appear in rendered metadata and break pattern matching.
const ZERO_WIDTH = /[\u200b-\u200d\u2060\ufeff]/g;
// JavaScript's \s already covers NBSP, narrow NBSP (U+202F), ideographic space, etc.
const ANY_WHITESPACE = /\s+/g;

/** Lower-cases, strips zero-width characters and collapses all Unicode whitespace. */
export function normalizeText(raw: string): string {
  return raw.replace(ZERO_WIDTH, '').replace(ANY_WHITESPACE, ' ').trim().toLowerCase();
}
