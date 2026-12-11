import { describe, expect, it } from 'vitest';
import { parseEnglishViewCount } from '@/core/normalization/view-count';

describe('parseEnglishViewCount', () => {
  it.each([
    // Prompt §10 table
    ['1,234 views', 1234, 'exact'],
    ['45K views', 45_000, 'approximate'],
    ['1.2M views', 1_200_000, 'approximate'],
    ['2.5B views', 2_500_000_000, 'approximate'],
    ['1.5 lakh views', 150_000, 'approximate'],
    ['2 crore views', 20_000_000, 'approximate'],
    ['1,23,456 views', 123_456, 'exact'],
    ['No views', 0, 'exact'],
    // Compact search UI observed 2026-12-11 (no "views" word)
    ['3.7M', 3_700_000, 'approximate'],
    ['940K', 940_000, 'approximate'],
    ['881', 881, 'exact'],
    ['20M', 20_000_000, 'approximate'],
    // Singular, case, whitespace
    ['1 view', 1, 'exact'],
    ['0 views', 0, 'exact'],
    ['45k VIEWS', 45_000, 'approximate'],
    ['  1.2m   views ', 1_200_000, 'approximate'],
    ['1.5\u00a0lakh\u202fviews', 150_000, 'approximate'],
    ['\u200b45K\u200b views', 45_000, 'approximate'],
    ['3 lakhs views', 300_000, 'approximate'],
    ['4 lac views', 400_000, 'approximate'],
    ['1.2 crores views', 12_000_000, 'approximate'],
    ['5 cr views', 50_000_000, 'approximate'],
    ['12,34,56,789 views', 123_456_789, 'exact'],
    ['1,234,567 views', 1_234_567, 'exact'],
    ['no view', 0, 'exact'],
  ] as const)('%j → %d (%s)', (input, value, precision) => {
    expect(parseEnglishViewCount(input)).toEqual({ value, precision });
  });

  it.each([
    ['empty', ''],
    ['whitespace only', '   '],
    ['Unknown', 'Unknown'],
    ['live concurrent viewers are not views', '447 watching'],
    ['recorded stream date text', 'Streamed 10y ago'],
    ['age text', '7y ago'],
    ['bad comma grouping', '12,34 views'],
    ['bad western grouping', '1,2345 views'],
    ['comma with suffix', '1,2K views'],
    ['European decimal comma', '1,2 Mio. Aufrufe'],
    ['German', '1.234 Aufrufe'],
    ['Hindi digits/words', '१२ लाख बार देखा गया'],
    ['fraction without suffix', '1.5 views'],
    ['negative', '-5 views'],
    ['unknown suffix', '5T views'],
    ['trailing words', '5K views today'],
    ['overflow', '99999999999999999999 views'],
  ])('returns unknown for %s', (_label, input) => {
    expect(parseEnglishViewCount(input)).toEqual({ value: null, precision: 'unknown' });
  });
});
