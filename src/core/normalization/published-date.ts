import type { Precision } from '../types/metadata';
import { normalizeText } from './text';

/** What the publication text describes; used by classification (recorded vs scheduled streams). */
export type PublishedKind = 'uploaded' | 'streamed' | 'premiered' | 'scheduled';

export interface ParsedPublished {
  /** Epoch milliseconds, or null when unknown or not yet published. */
  readonly publishedAt: number | null;
  readonly precision: Precision;
  readonly kind: PublishedKind;
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
// Calendar-average lengths: relative labels are approximate anyway.
const MONTH = 30.436875 * DAY;
const YEAR = 365.2425 * DAY;

const UNIT_MS: Readonly<Record<string, number>> = {
  s: SECOND,
  sec: SECOND,
  secs: SECOND,
  second: SECOND,
  seconds: SECOND,
  // YouTube's compact UI uses "mo" for months, so a bare "m" is minutes (like "h" for hours).
  m: MINUTE,
  min: MINUTE,
  mins: MINUTE,
  minute: MINUTE,
  minutes: MINUTE,
  h: HOUR,
  hr: HOUR,
  hrs: HOUR,
  hour: HOUR,
  hours: HOUR,
  d: DAY,
  day: DAY,
  days: DAY,
  w: WEEK,
  wk: WEEK,
  wks: WEEK,
  week: WEEK,
  weeks: WEEK,
  mo: MONTH,
  mos: MONTH,
  month: MONTH,
  months: MONTH,
  y: YEAR,
  yr: YEAR,
  yrs: YEAR,
  year: YEAR,
  years: YEAR,
};

const RELATIVE = /^(\d+|an?) ?([a-z]+) ago$/;
const SCHEDULED = /^(scheduled for|premieres|upcoming|starts|waiting for)\b/;
const PREFIX = /^(streamed|premiered)(?: live)? (.+)$/;

const MONTHS: Readonly<Record<string, number>> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};
const MONTH_DAY_YEAR = /^([a-z]+)\.? (\d{1,2}),? (\d{4})$/;
const DAY_MONTH_YEAR = /^(\d{1,2}) ([a-z]+)\.?,? (\d{4})$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const UNKNOWN: ParsedPublished = { publishedAt: null, precision: 'unknown', kind: 'uploaded' };

/**
 * Parses English publication text ("7y ago", "3 weeks ago", "Streamed 2 years ago", "Yesterday",
 * "Jan 5, 2024"). `referenceTime` must be one fixed timestamp per sorting operation so that all
 * relative values are comparable. Relative values are approximate; calendar dates are exact.
 */
export function parseEnglishPublished(raw: string, referenceTime: number): ParsedPublished {
  let text = normalizeText(raw);
  if (text === '') return UNKNOWN;

  if (SCHEDULED.test(text)) {
    return { publishedAt: null, precision: 'unknown', kind: 'scheduled' };
  }

  let kind: PublishedKind = 'uploaded';
  const prefixed = PREFIX.exec(text);
  if (prefixed) {
    const [, label = '', rest = ''] = prefixed;
    kind = label === 'streamed' ? 'streamed' : 'premiered';
    text = rest;
  }

  if (text === 'yesterday') {
    return { publishedAt: referenceTime - DAY, precision: 'approximate', kind };
  }
  if (text === 'today' || text === 'just now') {
    return { publishedAt: referenceTime, precision: 'approximate', kind };
  }

  const relative = RELATIVE.exec(text);
  if (relative) {
    const [, amountText = '', unit = ''] = relative;
    const unitMs = UNIT_MS[unit];
    if (unitMs === undefined) return { ...UNKNOWN, kind };
    const amount = amountText === 'a' || amountText === 'an' ? 1 : Number(amountText);
    return { publishedAt: referenceTime - amount * unitMs, precision: 'approximate', kind };
  }

  const calendar = parseCalendarDate(text);
  if (calendar !== null) return { publishedAt: calendar, precision: 'exact', kind };

  return { ...UNKNOWN, kind };
}

function parseCalendarDate(text: string): number | null {
  const iso = ISO_DATE.exec(text);
  if (iso) {
    const [, y = '', m = '', d = ''] = iso;
    return utcDate(Number(y), Number(m) - 1, Number(d));
  }
  const mdy = MONTH_DAY_YEAR.exec(text);
  if (mdy) {
    const [, month = '', d = '', y = ''] = mdy;
    const monthIndex = MONTHS[month];
    return monthIndex === undefined ? null : utcDate(Number(y), monthIndex, Number(d));
  }
  const dmy = DAY_MONTH_YEAR.exec(text);
  if (dmy) {
    const [, d = '', month = '', y = ''] = dmy;
    const monthIndex = MONTHS[month];
    return monthIndex === undefined ? null : utcDate(Number(y), monthIndex, Number(d));
  }
  return null;
}

/** Builds a UTC date, rejecting impossible dates such as 31 February (Date.UTC would roll over). */
function utcDate(year: number, monthIndex: number, day: number): number | null {
  const time = Date.UTC(year, monthIndex, day);
  const date = new Date(time);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== monthIndex ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return time;
}
