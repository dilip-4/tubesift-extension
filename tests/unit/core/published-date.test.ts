import { describe, expect, it } from 'vitest';
import { parseEnglishPublished } from '@/core/normalization/published-date';

const REF = Date.UTC(2026, 11, 11, 12, 0, 0);
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30.436875 * DAY;
const YEAR = 365.2425 * DAY;

describe('parseEnglishPublished — relative', () => {
  it.each([
    // Compact search UI observed 2026-12-11
    ['7y ago', REF - 7 * YEAR],
    ['6mo ago', REF - 6 * MONTH],
    ['4w ago', REF - 4 * WEEK],
    ['4d ago', REF - 4 * DAY],
    ['14h ago', REF - 14 * HOUR],
    ['5m ago', REF - 5 * MINUTE],
    ['30s ago', REF - 30 * SECOND],
    // Long forms
    ['3 years ago', REF - 3 * YEAR],
    ['1 year ago', REF - YEAR],
    ['2 months ago', REF - 2 * MONTH],
    ['1 week ago', REF - WEEK],
    ['5 days ago', REF - 5 * DAY],
    ['10 hours ago', REF - 10 * HOUR],
    ['15 minutes ago', REF - 15 * MINUTE],
    ['45 seconds ago', REF - 45 * SECOND],
    ['an hour ago', REF - HOUR],
    ['a day ago', REF - DAY],
    ['Yesterday', REF - DAY],
    ['today', REF],
    ['3 Weeks\u00a0Ago', REF - 3 * WEEK],
  ])('%j is approximate', (input, expected) => {
    expect(parseEnglishPublished(input, REF)).toEqual({
      publishedAt: expected,
      precision: 'approximate',
      kind: 'uploaded',
    });
  });

  it('uses the supplied reference timestamp consistently', () => {
    const a = parseEnglishPublished('2d ago', REF).publishedAt;
    const b = parseEnglishPublished('1d ago', REF).publishedAt;
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect((b ?? 0) - (a ?? 0)).toBe(DAY);
  });
});

describe('parseEnglishPublished — stream and premiere labels', () => {
  it('recognises recorded streams', () => {
    expect(parseEnglishPublished('Streamed 10y ago', REF)).toEqual({
      publishedAt: REF - 10 * YEAR,
      precision: 'approximate',
      kind: 'streamed',
    });
    expect(parseEnglishPublished('Streamed live 2 days ago', REF).kind).toBe('streamed');
  });

  it('recognises premieres that already happened', () => {
    expect(parseEnglishPublished('Premiered 3 days ago', REF)).toEqual({
      publishedAt: REF - 3 * DAY,
      precision: 'approximate',
      kind: 'premiered',
    });
  });

  it.each(['Scheduled for 12/25/26, 10:00 AM', 'Premieres 25/12/2026, 10:00', 'Upcoming'])(
    'marks %j as scheduled without a date',
    (input) => {
      expect(parseEnglishPublished(input, REF)).toEqual({
        publishedAt: null,
        precision: 'unknown',
        kind: 'scheduled',
      });
    },
  );

  it('keeps the kind when the rest is unparseable', () => {
    expect(parseEnglishPublished('Streamed sometime', REF)).toEqual({
      publishedAt: null,
      precision: 'unknown',
      kind: 'streamed',
    });
  });
});

describe('parseEnglishPublished — explicit dates', () => {
  it.each([
    ['Jan 5, 2024', Date.UTC(2024, 0, 5)],
    ['January 5, 2024', Date.UTC(2024, 0, 5)],
    ['Sept. 30, 2023', Date.UTC(2023, 8, 30)],
    ['5 Jan 2024', Date.UTC(2024, 0, 5)],
    ['29 Feb 2024', Date.UTC(2024, 1, 29)],
    ['2024-01-05', Date.UTC(2024, 0, 5)],
  ])('%j is exact', (input, expected) => {
    expect(parseEnglishPublished(input, REF)).toEqual({
      publishedAt: expected,
      precision: 'exact',
      kind: 'uploaded',
    });
  });

  it.each(['Feb 30, 2024', '29 Feb 2023', '2024-13-01', 'Foo 5, 2024', '5 Bar 2024'])(
    'rejects impossible date %j',
    (input) => {
      expect(parseEnglishPublished(input, REF).publishedAt).toBeNull();
    },
  );
});

describe('parseEnglishPublished — unknown', () => {
  it.each([
    '',
    'recently',
    '3 fortnights ago',
    'vor 3 Jahren',
    'il y a 2 ans',
    '3 साल पहले',
    '447 watching',
    '7y',
  ])('%j is unknown', (input) => {
    expect(parseEnglishPublished(input, REF)).toEqual({
      publishedAt: null,
      precision: 'unknown',
      kind: 'uploaded',
    });
  });
});
