import { normalizeText } from './text';

const MINUTES_SECONDS = /^(\d+):([0-5]\d)$/;
const HOURS_MINUTES_SECONDS = /^(\d+):([0-5]\d):([0-5]\d)$/;

/**
 * Parses a clock-style duration badge ("0:45", "12:30", "1:24:30") into seconds.
 * Returns null for anything else, including live/upcoming badge text ("LIVE", "UPCOMING").
 * Clock notation is locale-independent.
 */
export function parseClockDuration(raw: string): number | null {
  const text = normalizeText(raw);
  const hms = HOURS_MINUTES_SECONDS.exec(text);
  if (hms) {
    const [, h = '', m = '', s = ''] = hms;
    return Number(h) * 3600 + Number(m) * 60 + Number(s);
  }
  const ms = MINUTES_SECONDS.exec(text);
  if (ms) {
    const [, m = '', s = ''] = ms;
    return Number(m) * 60 + Number(s);
  }
  return null;
}

const UNIT_SECONDS = { hour: 3600, minute: 60, second: 1 } as const;
type DurationUnit = keyof typeof UNIT_SECONDS;
const UNIT_ORDER: readonly DurationUnit[] = ['hour', 'minute', 'second'];
const ACCESSIBLE_PART = /^(\d+) (hour|minute|second)s?$/;

function isDurationUnit(value: string): value is DurationUnit {
  return Object.hasOwn(UNIT_SECONDS, value);
}

/**
 * Parses an English accessible duration label ("2 hours, 48 minutes, 8 seconds") into seconds.
 * Units must appear at most once and in descending order; otherwise the label is rejected.
 */
export function parseEnglishAccessibleDuration(raw: string): number | null {
  const text = normalizeText(raw);
  if (text === '') return null;

  const parts = text.split(/,\s*|\s+and\s+/);
  let total = 0;
  let lastUnitIndex = -1;
  for (const part of parts) {
    const match = ACCESSIBLE_PART.exec(part);
    if (!match) return null;
    const [, amount = '', unit = ''] = match;
    if (!isDurationUnit(unit)) return null;
    const unitIndex = UNIT_ORDER.indexOf(unit);
    if (unitIndex <= lastUnitIndex) return null;
    lastUnitIndex = unitIndex;
    total += Number(amount) * UNIT_SECONDS[unit];
  }
  return total;
}
