import { parseClockDuration, parseEnglishAccessibleDuration } from './duration';
import { parseEnglishPublished, type ParsedPublished } from './published-date';
import { parseEnglishViewCount, UNKNOWN_VIEW_COUNT, type ParsedViewCount } from './view-count';

/**
 * Locale-specific metadata parsing. Additional locales implement this interface; unsupported
 * locales fall back to a parser that returns unknown values rather than wrong numbers or dates.
 */
export interface MetadataParser {
  readonly locale: string;
  readonly supported: boolean;
  parseViewCount(text: string): ParsedViewCount;
  /** Clock badge ("12:30"); notation is locale-independent. */
  parseClockDuration(text: string): number | null;
  /** Accessible label ("12 minutes, 30 seconds"); wording is locale-specific. */
  parseAccessibleDuration(text: string): number | null;
  parsePublished(text: string, referenceTime: number): ParsedPublished;
}

export const englishParser: MetadataParser = {
  locale: 'en',
  supported: true,
  parseViewCount: parseEnglishViewCount,
  parseClockDuration,
  parseAccessibleDuration: parseEnglishAccessibleDuration,
  parsePublished: parseEnglishPublished,
};

const unsupportedParser: MetadataParser = {
  locale: 'unsupported',
  supported: false,
  parseViewCount: () => UNKNOWN_VIEW_COUNT,
  parseClockDuration,
  parseAccessibleDuration: () => null,
  parsePublished: () => ({ publishedAt: null, precision: 'unknown', kind: 'uploaded' }),
};

/** Picks a parser from a BCP 47 language tag such as the page's `<html lang>`. */
export function getMetadataParser(languageTag: string | null | undefined): MetadataParser {
  const primary = (languageTag ?? '').trim().toLowerCase().split(/[-_]/)[0];
  return primary === 'en' ? englishParser : unsupportedParser;
}
