import { describe, expect, it } from 'vitest';
import { parseClockDuration, parseEnglishAccessibleDuration } from '@/core/normalization/duration';

describe('parseClockDuration', () => {
  it.each([
    ['0:45', 45],
    ['12:30', 750],
    ['1:24:30', 5070],
    ['2:48:08', 10_088],
    ['62:55:08', 226_508],
    ['0:00', 0],
    ['  13:42\u00a0', 822],
  ])('%j → %d seconds', (input, seconds) => {
    expect(parseClockDuration(input)).toBe(seconds);
  });

  it.each([
    ['LIVE'],
    ['UPCOMING'],
    ['SHORTS'],
    [''],
    ['1:5'],
    ['12:60'],
    ['1:60:00'],
    ['1:00:60'],
    [':30'],
    ['1:2:3:4'],
    ['-1:30'],
    ['1:24:30:'],
    ['12.30'],
    // The overlay's innerText duplicates its text; it must be rejected, not misread.
    ['1:53:081:53:08'],
  ])('rejects %j', (input) => {
    expect(parseClockDuration(input)).toBeNull();
  });
});

describe('parseEnglishAccessibleDuration', () => {
  it.each([
    ['2 hours, 48 minutes, 8 seconds', 10_088],
    ['13 minutes, 42 seconds', 822],
    ['1 hour', 3600],
    ['1 hour, 1 second', 3601],
    ['45 seconds', 45],
    ['1 minute and 5 seconds', 65],
    ['62 hours', 223_200],
  ])('%j → %d seconds', (input, seconds) => {
    expect(parseEnglishAccessibleDuration(input)).toBe(seconds);
  });

  it.each([
    [''],
    ['LIVE'],
    ['5 minutes, 2 hours'],
    ['5 minutes, 5 minutes'],
    ['two minutes'],
    ['5 mins'],
    ['3 days'],
    ['2 Stunden, 3 Minuten'],
  ])('rejects %j', (input) => {
    expect(parseEnglishAccessibleDuration(input)).toBeNull();
  });
});
