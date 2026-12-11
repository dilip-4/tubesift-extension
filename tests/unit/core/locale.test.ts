import { describe, expect, it } from 'vitest';
import { englishParser, getMetadataParser } from '@/core/normalization/locale';

describe('getMetadataParser', () => {
  it.each(['en', 'en-US', 'en-GB', 'EN_in', ' en '])('selects English for %j', (tag) => {
    expect(getMetadataParser(tag)).toBe(englishParser);
  });

  it.each(['de', 'hi-IN', 'fr-FR', '', null, undefined])(
    'returns an unsupported parser for %j',
    (tag) => {
      const parser = getMetadataParser(tag);
      expect(parser.supported).toBe(false);
      expect(parser.parseViewCount('1.2M views')).toEqual({ value: null, precision: 'unknown' });
      expect(parser.parseAccessibleDuration('2 hours')).toBeNull();
      expect(parser.parsePublished('3 years ago', 0)).toEqual({
        publishedAt: null,
        precision: 'unknown',
        kind: 'uploaded',
      });
      // Clock notation is universal, so durations still work.
      expect(parser.parseClockDuration('12:30')).toBe(750);
    },
  );

  it('English parser delegates to the English implementations', () => {
    expect(englishParser.parseViewCount('45K')).toEqual({
      value: 45_000,
      precision: 'approximate',
    });
    expect(englishParser.parseAccessibleDuration('1 minute')).toBe(60);
    expect(englishParser.parsePublished('1d ago', 86_400_000).publishedAt).toBe(0);
  });
});
