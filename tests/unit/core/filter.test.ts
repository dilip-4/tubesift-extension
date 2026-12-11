import { describe, expect, it } from 'vitest';
import {
  countActiveFilters,
  evaluateFilters,
  hasActiveFilters,
  NO_FILTERS,
  type FilterableMetadata,
  type FilterCriteria,
} from '@/core/filtering/filter';

const video = (overrides: Partial<FilterableMetadata> = {}): FilterableMetadata => ({
  viewCount: 50_000,
  durationSeconds: 1800,
  isShort: false,
  isLive: false,
  isUpcoming: false,
  ...overrides,
});

const criteria = (overrides: Partial<FilterCriteria> = {}): FilterCriteria => ({
  ...NO_FILTERS,
  ...overrides,
});

describe('evaluateFilters', () => {
  it('shows everything with no filters', () => {
    expect(evaluateFilters(video({ viewCount: null }), NO_FILTERS)).toEqual({
      visible: true,
      reasons: [],
    });
  });

  describe('view count range (inclusive)', () => {
    const c = criteria({ minViews: 1000, maxViews: 50_000 });
    it.each([
      [999, false, ['views-below-min']],
      [1000, true, []],
      [50_000, true, []],
      [50_001, false, ['views-above-max']],
    ])('%d views → visible=%s', (viewCount, visible, reasons) => {
      expect(evaluateFilters(video({ viewCount }), c)).toEqual({ visible, reasons });
    });

    it('supports "under 100 views" (max only)', () => {
      const under = criteria({ maxViews: 100 });
      expect(evaluateFilters(video({ viewCount: 0 }), under).visible).toBe(true);
      expect(evaluateFilters(video({ viewCount: 101 }), under).visible).toBe(false);
    });

    it('supports "at least 10,000 views" (min only)', () => {
      const atLeast = criteria({ minViews: 10_000 });
      expect(evaluateFilters(video({ viewCount: 10_000 }), atLeast).visible).toBe(true);
      expect(evaluateFilters(video({ viewCount: 9_999 }), atLeast).visible).toBe(false);
    });
  });

  describe('duration range (inclusive, seconds)', () => {
    const c = criteria({ minDurationSeconds: 900, maxDurationSeconds: 3600 });
    it.each([
      [899, false, ['duration-below-min']],
      [900, true, []],
      [3600, true, []],
      [3601, false, ['duration-above-max']],
    ])('%d s → visible=%s', (durationSeconds, visible, reasons) => {
      expect(evaluateFilters(video({ durationSeconds }), c)).toEqual({ visible, reasons });
    });
  });

  describe('unknown metadata policy', () => {
    it('includes unknown values when includeUnknown is true', () => {
      const c = criteria({ minViews: 10, minDurationSeconds: 60, includeUnknown: true });
      expect(evaluateFilters(video({ viewCount: null, durationSeconds: null }), c).visible).toBe(
        true,
      );
    });

    it('excludes unknown values when includeUnknown is false', () => {
      const c = criteria({ minViews: 10, minDurationSeconds: 60, includeUnknown: false });
      expect(evaluateFilters(video({ viewCount: null, durationSeconds: null }), c)).toEqual({
        visible: false,
        reasons: ['views-unknown', 'duration-unknown'],
      });
    });

    it('ignores unknown values for dimensions without an active range', () => {
      const c = criteria({ minViews: 10, includeUnknown: false });
      expect(evaluateFilters(video({ durationSeconds: null }), c).visible).toBe(true);
    });
  });

  describe('type filters', () => {
    it('hides confidently identified Shorts only when enabled', () => {
      expect(evaluateFilters(video({ isShort: true }), NO_FILTERS).visible).toBe(true);
      expect(evaluateFilters(video({ isShort: true }), criteria({ hideShorts: true }))).toEqual({
        visible: false,
        reasons: ['short'],
      });
    });

    it('treats live and upcoming independently', () => {
      const hideLive = criteria({ hideLive: true });
      expect(evaluateFilters(video({ isLive: true }), hideLive).visible).toBe(false);
      expect(evaluateFilters(video({ isUpcoming: true }), hideLive).visible).toBe(true);

      const hideUpcoming = criteria({ hideUpcoming: true });
      expect(evaluateFilters(video({ isUpcoming: true }), hideUpcoming).visible).toBe(false);
      expect(evaluateFilters(video({ isLive: true }), hideUpcoming).visible).toBe(true);
    });

    it('does not hide short-duration regular videos as Shorts', () => {
      expect(
        evaluateFilters(
          video({ durationSeconds: 30, isShort: false }),
          criteria({ hideShorts: true }),
        ).visible,
      ).toBe(true);
    });
  });

  it('combines every condition with AND semantics (prompt §8.6 example)', () => {
    const c = criteria({
      minViews: 10_000,
      maxViews: 100_000,
      minDurationSeconds: 15 * 60,
      maxDurationSeconds: 60 * 60,
      hideShorts: true,
      hideLive: true,
    });
    expect(evaluateFilters(video({ viewCount: 50_000, durationSeconds: 1800 }), c).visible).toBe(
      true,
    );
    expect(evaluateFilters(video({ viewCount: 5_000, durationSeconds: 1800 }), c).visible).toBe(
      false,
    );
    expect(evaluateFilters(video({ viewCount: 50_000, durationSeconds: 600 }), c).visible).toBe(
      false,
    );
    expect(evaluateFilters(video({ isLive: true }), c).visible).toBe(false);
    expect(
      evaluateFilters(video({ viewCount: 500, durationSeconds: 7200, isShort: true }), c),
    ).toEqual({
      visible: false,
      reasons: ['short', 'views-below-min', 'duration-above-max'],
    });
  });
});

describe('active filter counting', () => {
  it('counts each enabled condition and ignores the unknown policy', () => {
    expect(countActiveFilters(NO_FILTERS)).toBe(0);
    expect(hasActiveFilters(NO_FILTERS)).toBe(false);
    expect(hasActiveFilters(criteria({ includeUnknown: false }))).toBe(false);
    expect(
      countActiveFilters(
        criteria({
          minViews: 1,
          maxViews: 2,
          minDurationSeconds: 3,
          maxDurationSeconds: 4,
          hideShorts: true,
          hideLive: true,
          hideUpcoming: true,
        }),
      ),
    ).toBe(7);
    expect(hasActiveFilters(criteria({ hideLive: true }))).toBe(true);
  });
});
