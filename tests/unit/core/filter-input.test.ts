import { describe, expect, it } from 'vitest';
import { NO_FILTERS } from '@/core/filtering/filter';
import {
  criteriaToFormInput,
  parseFilterCriteria,
  parseMinutesInput,
  parseViewsInput,
  validateFilterForm,
  type FilterFormInput,
} from '@/core/validation/filter-input';

const form = (overrides: Partial<FilterFormInput> = {}): FilterFormInput => ({
  minViews: '',
  maxViews: '',
  minDurationMinutes: '',
  maxDurationMinutes: '',
  hideShorts: false,
  hideLive: false,
  hideUpcoming: false,
  includeUnknown: true,
  ...overrides,
});

describe('parseViewsInput', () => {
  it.each([
    ['', null],
    ['  ', null],
    ['0', 0],
    ['10000', 10_000],
    ['10,000', 10_000],
    ['1,000,000', 1_000_000],
    ['10k', 10_000],
    ['10K', 10_000],
    ['1.5M', 1_500_000],
    ['2b', 2_000_000_000],
    [' 250 ', 250],
  ])('%j → %s', (input, value) => {
    expect(parseViewsInput(input)).toEqual({ value });
  });

  it.each(['-5', 'abc', '1.5', '10,00', '1e6', '5 views', '10kk', '1.5T'])(
    'rejects %j',
    (input) => {
      expect(parseViewsInput(input)).toHaveProperty('error');
    },
  );

  it('rejects values above the maximum', () => {
    expect(parseViewsInput('2000b')).toEqual({ error: 'Enter at most 1 trillion views.' });
  });
});

describe('parseMinutesInput', () => {
  it.each([
    ['', null],
    ['0', 0],
    ['15', 900],
    ['0.5', 30],
    ['90', 5400],
    ['1.25', 75],
  ])('%j minutes → %s seconds', (input, value) => {
    expect(parseMinutesInput(input)).toEqual({ value });
  });

  it.each(['-1', 'ten', '1:30', '1,5', '.5'])('rejects %j', (input) => {
    expect(parseMinutesInput(input)).toHaveProperty('error');
  });

  it('rejects absurdly long durations', () => {
    expect(parseMinutesInput('100001')).toHaveProperty('error');
  });
});

describe('validateFilterForm', () => {
  it('accepts an empty form as no filters', () => {
    expect(validateFilterForm(form())).toEqual({ ok: true, criteria: NO_FILTERS });
  });

  it('normalises minutes to seconds and passes flags through', () => {
    expect(
      validateFilterForm(
        form({
          minViews: '10k',
          maxViews: '100,000',
          minDurationMinutes: '15',
          maxDurationMinutes: '60',
          hideShorts: true,
          hideLive: true,
          hideUpcoming: true,
          includeUnknown: false,
        }),
      ),
    ).toEqual({
      ok: true,
      criteria: {
        minViews: 10_000,
        maxViews: 100_000,
        minDurationSeconds: 900,
        maxDurationSeconds: 3600,
        hideShorts: true,
        hideLive: true,
        hideUpcoming: true,
        includeUnknown: false,
      },
    });
  });

  it('accepts equal minimum and maximum (inclusive range)', () => {
    expect(validateFilterForm(form({ minViews: '500', maxViews: '500' })).ok).toBe(true);
  });

  it('reports inverted ranges on the maximum field and applies nothing', () => {
    expect(
      validateFilterForm(
        form({
          minViews: '50000',
          maxViews: '1000',
          minDurationMinutes: '60',
          maxDurationMinutes: '5',
        }),
      ),
    ).toEqual({
      ok: false,
      errors: {
        maxViews: 'Maximum views must be at least the minimum.',
        maxDurationMinutes: 'Maximum duration must be at least the minimum.',
      },
    });
  });

  it('reports each malformed field', () => {
    const result = validateFilterForm(
      form({ minViews: 'lots', maxViews: '-1', minDurationMinutes: 'x', maxDurationMinutes: '-2' }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.keys(result.errors).sort()).toEqual([
        'maxDurationMinutes',
        'maxViews',
        'minDurationMinutes',
        'minViews',
      ]);
    }
  });
});

describe('criteriaToFormInput', () => {
  it('round-trips through validation', () => {
    const criteria = {
      ...NO_FILTERS,
      minViews: 1000,
      maxDurationSeconds: 90,
      hideShorts: true,
    };
    const input = criteriaToFormInput(criteria);
    expect(input).toMatchObject({ minViews: '1000', maxViews: '', maxDurationMinutes: '1.5' });
    expect(validateFilterForm(input)).toEqual({ ok: true, criteria });
  });

  it('renders empty criteria as empty fields', () => {
    expect(criteriaToFormInput(NO_FILTERS)).toEqual(form());
  });
});

describe('parseFilterCriteria (untrusted data)', () => {
  it('accepts valid criteria', () => {
    expect(parseFilterCriteria(NO_FILTERS)).toEqual(NO_FILTERS);
    const full = {
      ...NO_FILTERS,
      minViews: 1,
      maxViews: 2,
      minDurationSeconds: 3,
      maxDurationSeconds: 4,
    };
    expect(parseFilterCriteria(full)).toEqual(full);
  });

  it('drops unknown extra properties', () => {
    expect(parseFilterCriteria({ ...NO_FILTERS, injected: '<script>' })).toEqual(NO_FILTERS);
  });

  it.each([
    ['null', null],
    ['string', 'filters'],
    ['missing field', { ...NO_FILTERS, hideLive: undefined }],
    ['negative bound', { ...NO_FILTERS, minViews: -1 }],
    ['fractional bound', { ...NO_FILTERS, minViews: 1.5 }],
    ['string bound', { ...NO_FILTERS, maxViews: '100' }],
    ['huge bound', { ...NO_FILTERS, maxViews: 1e13 }],
    ['NaN bound', { ...NO_FILTERS, minDurationSeconds: Number.NaN }],
    ['non-boolean flag', { ...NO_FILTERS, hideShorts: 'yes' }],
    ['inverted views', { ...NO_FILTERS, minViews: 10, maxViews: 5 }],
    ['inverted duration', { ...NO_FILTERS, minDurationSeconds: 10, maxDurationSeconds: 5 }],
  ])('rejects %s', (_label, value) => {
    expect(parseFilterCriteria(value)).toBeNull();
  });
});
