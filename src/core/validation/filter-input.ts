import type { FilterCriteria } from '../filtering/filter';

/** Raw values as typed in the filter panel. Durations are entered in minutes. */
export interface FilterFormInput {
  readonly minViews: string;
  readonly maxViews: string;
  readonly minDurationMinutes: string;
  readonly maxDurationMinutes: string;
  readonly hideShorts: boolean;
  readonly hideLive: boolean;
  readonly hideUpcoming: boolean;
  readonly includeUnknown: boolean;
}

export type FilterFormField = 'minViews' | 'maxViews' | 'minDurationMinutes' | 'maxDurationMinutes';

export type FilterFormErrors = Partial<Record<FilterFormField, string>>;

export type FilterFormResult =
  | { readonly ok: true; readonly criteria: FilterCriteria }
  | { readonly ok: false; readonly errors: FilterFormErrors };

/** Upper bounds keep values meaningful and far inside safe-integer range. */
export const MAX_VIEWS = 1e12;
export const MAX_DURATION_MINUTES = 100_000;

const PLAIN_INTEGER = /^\d+$/;
const GROUPED_INTEGER = /^\d{1,3}(?:,\d{3})+$/;
const ABBREVIATED = /^(\d+(?:\.\d+)?)\s*([kmb])$/i;
const DECIMAL = /^\d+(?:\.\d+)?$/;
const SUFFIX_MULTIPLIER: Readonly<Record<string, number>> = { k: 1e3, m: 1e6, b: 1e9 };

type ParseOutcome = { readonly value: number | null } | { readonly error: string };

/** Accepts "10000", "10,000", "10k", "1.5M". Empty means "no bound". */
export function parseViewsInput(raw: string): ParseOutcome {
  const text = raw.trim();
  if (text === '') return { value: null };

  let value: number | null = null;
  if (PLAIN_INTEGER.test(text) || GROUPED_INTEGER.test(text)) {
    value = Number(text.replaceAll(',', ''));
  } else {
    const abbreviated = ABBREVIATED.exec(text);
    if (abbreviated) {
      const [, amount = '', suffix = ''] = abbreviated;
      value = Math.round(Number(amount) * (SUFFIX_MULTIPLIER[suffix.toLowerCase()] ?? Number.NaN));
    }
  }

  if (value === null || !Number.isFinite(value)) {
    return { error: 'Enter a whole number of views, such as 10000, 10,000 or 10K.' };
  }
  if (value > MAX_VIEWS) return { error: 'Enter at most 1 trillion views.' };
  return { value };
}

/** Accepts non-negative minutes, including decimals ("0.5"). Returns seconds. */
export function parseMinutesInput(raw: string): ParseOutcome {
  const text = raw.trim();
  if (text === '') return { value: null };
  if (!DECIMAL.test(text)) return { error: 'Enter a number of minutes, such as 15 or 0.5.' };
  const minutes = Number(text);
  if (minutes > MAX_DURATION_MINUTES) {
    return { error: `Enter at most ${MAX_DURATION_MINUTES.toLocaleString('en')} minutes.` };
  }
  return { value: Math.round(minutes * 60) };
}

/** Validates the whole form; invalid ranges are never applied. */
export function validateFilterForm(input: FilterFormInput): FilterFormResult {
  const errors: FilterFormErrors = {};
  const read = (field: FilterFormField, outcome: ParseOutcome): number | null => {
    if ('error' in outcome) {
      errors[field] = outcome.error;
      return null;
    }
    return outcome.value;
  };

  const minViews = read('minViews', parseViewsInput(input.minViews));
  const maxViews = read('maxViews', parseViewsInput(input.maxViews));
  const minDurationSeconds = read(
    'minDurationMinutes',
    parseMinutesInput(input.minDurationMinutes),
  );
  const maxDurationSeconds = read(
    'maxDurationMinutes',
    parseMinutesInput(input.maxDurationMinutes),
  );

  if (minViews !== null && maxViews !== null && minViews > maxViews) {
    errors.maxViews = 'Maximum views must be at least the minimum.';
  }
  if (
    minDurationSeconds !== null &&
    maxDurationSeconds !== null &&
    minDurationSeconds > maxDurationSeconds
  ) {
    errors.maxDurationMinutes = 'Maximum duration must be at least the minimum.';
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    criteria: {
      minViews,
      maxViews,
      minDurationSeconds,
      maxDurationSeconds,
      hideShorts: input.hideShorts,
      hideLive: input.hideLive,
      hideUpcoming: input.hideUpcoming,
      includeUnknown: input.includeUnknown,
    },
  };
}

/** Converts criteria back to form text, e.g. to pre-fill the panel with remembered filters. */
export function criteriaToFormInput(criteria: FilterCriteria): FilterFormInput {
  const minutes = (seconds: number | null): string =>
    seconds === null ? '' : String(Math.round((seconds / 60) * 100) / 100);
  return {
    minViews: criteria.minViews === null ? '' : String(criteria.minViews),
    maxViews: criteria.maxViews === null ? '' : String(criteria.maxViews),
    minDurationMinutes: minutes(criteria.minDurationSeconds),
    maxDurationMinutes: minutes(criteria.maxDurationSeconds),
    hideShorts: criteria.hideShorts,
    hideLive: criteria.hideLive,
    hideUpcoming: criteria.hideUpcoming,
    includeUnknown: criteria.includeUnknown,
  };
}

/**
 * Validates untrusted data (e.g. from storage) as FilterCriteria.
 * Returns null if it is not a well-formed, internally consistent criteria object.
 */
export function parseFilterCriteria(value: unknown): FilterCriteria | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;

  const minViews = readBound(record.minViews, MAX_VIEWS);
  const maxViews = readBound(record.maxViews, MAX_VIEWS);
  const minDurationSeconds = readBound(record.minDurationSeconds, MAX_DURATION_MINUTES * 60);
  const maxDurationSeconds = readBound(record.maxDurationSeconds, MAX_DURATION_MINUTES * 60);
  const { hideShorts, hideLive, hideUpcoming, includeUnknown } = record;

  if (
    minViews === undefined ||
    maxViews === undefined ||
    minDurationSeconds === undefined ||
    maxDurationSeconds === undefined ||
    typeof hideShorts !== 'boolean' ||
    typeof hideLive !== 'boolean' ||
    typeof hideUpcoming !== 'boolean' ||
    typeof includeUnknown !== 'boolean'
  ) {
    return null;
  }
  if (minViews !== null && maxViews !== null && minViews > maxViews) return null;
  if (
    minDurationSeconds !== null &&
    maxDurationSeconds !== null &&
    minDurationSeconds > maxDurationSeconds
  ) {
    return null;
  }
  return {
    minViews,
    maxViews,
    minDurationSeconds,
    maxDurationSeconds,
    hideShorts,
    hideLive,
    hideUpcoming,
    includeUnknown,
  };
}

/** `null` = no bound; `undefined` = invalid. */
function readBound(value: unknown, max: number): number | null | undefined {
  if (value === null) return null;
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max) {
    return value;
  }
  return undefined;
}
