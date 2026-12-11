import type { Precision } from '../types/metadata';
import { normalizeText } from './text';

export interface ParsedViewCount {
  readonly value: number | null;
  readonly precision: Precision;
}

export const UNKNOWN_VIEW_COUNT: ParsedViewCount = { value: null, precision: 'unknown' };

const MULTIPLIERS: Readonly<Record<string, number>> = {
  k: 1e3,
  m: 1e6,
  b: 1e9,
  lakh: 1e5,
  lakhs: 1e5,
  lac: 1e5,
  crore: 1e7,
  crores: 1e7,
  cr: 1e7,
};

// <number><optional suffix><optional "view"/"views">. YouTube's compact search UI omits the word
// "views" entirely ("3.7M"), so it is optional. Anything else (e.g. "447 watching") is rejected.
const VIEW_COUNT_PATTERN = /^(\d[\d,]*(?:\.\d+)?)\s*(k|m|b|lakhs?|lac|crores?|cr)?(?:\s+views?)?$/;

const WESTERN_GROUPING = /^\d{1,3}(?:,\d{3})+$/;
// Indian grouping: last group of three, earlier groups of two (1,23,456 / 12,34,56,789).
const INDIAN_GROUPING = /^\d{1,2}(?:,\d{2})*,\d{3}$/;

/**
 * Parses English view-count text, including Indian lakh/crore conventions.
 * Returns unknown for anything it cannot interpret with confidence; it never guesses.
 */
export function parseEnglishViewCount(raw: string): ParsedViewCount {
  const text = normalizeText(raw);
  if (text === 'no views' || text === 'no view') {
    return { value: 0, precision: 'exact' };
  }

  const match = VIEW_COUNT_PATTERN.exec(text);
  if (!match) return UNKNOWN_VIEW_COUNT;
  const [, numberPart = '', suffix] = match;

  const hasComma = numberPart.includes(',');
  const hasDecimal = numberPart.includes('.');
  if (hasComma && (hasDecimal || suffix !== undefined)) return UNKNOWN_VIEW_COUNT;
  if (hasComma && !WESTERN_GROUPING.test(numberPart) && !INDIAN_GROUPING.test(numberPart)) {
    return UNKNOWN_VIEW_COUNT;
  }
  // A fractional count only makes sense with an abbreviation ("1.2M"), never as "1.5 views".
  if (hasDecimal && suffix === undefined) return UNKNOWN_VIEW_COUNT;

  const base = Number(numberPart.replaceAll(',', ''));
  const multiplier = suffix === undefined ? 1 : (MULTIPLIERS[suffix] ?? Number.NaN);
  const value = Math.round(base * multiplier);
  if (!Number.isSafeInteger(value) || value < 0) return UNKNOWN_VIEW_COUNT;

  return { value, precision: suffix === undefined ? 'exact' : 'approximate' };
}
