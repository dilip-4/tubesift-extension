import { describe, expect, it } from 'vitest';
import type { PageState } from '@/application/page-controller';
import type { SessionSnapshot } from '@/application/search-session';
import {
  listActiveFilters,
  NO_FILTERS,
  removeFilter,
  type FilterCriteria,
} from '@/core/filtering/filter';
import { DEFAULT_SETTINGS } from '@/core/settings/schema';
import { counterText, filterChipLabel, notices, plural, statusLineText } from '@/ui/shared/format';

const SNAP: SessionSnapshot = {
  status: 'ready',
  sortMode: 'original',
  filters: NO_FILTERS,
  eligibleCount: 38,
  visibleCount: 38,
  unknownForSortCount: 0,
  unknownViewsCount: 0,
  newSinceSortCount: 0,
  hiddenShortsShelfCount: 0,
  unsortedPlaylistCount: 0,
};
const state = (s: Partial<SessionSnapshot>, extra: Partial<PageState> = {}): PageState => ({
  phase: 'active',
  session: { ...SNAP, ...s },
  settings: DEFAULT_SETTINGS,
  showOnboarding: false,
  localeSupported: true,
  canSort: true,
  ...extra,
});

describe('plural / counterText', () => {
  it('pluralises with grouping', () => {
    expect(plural(1, 'video')).toBe('1 video');
    expect(plural(1234, 'video')).toBe('1,234 videos');
  });

  it('describes loaded and visible counts from observed data only', () => {
    expect(counterText(SNAP)).toBe('38 videos loaded so far');
    expect(counterText({ ...SNAP, visibleCount: 24 })).toBe(
      'Showing 24 of 38 videos loaded so far',
    );
    expect(counterText({ ...SNAP, filters: { ...NO_FILTERS, hideLive: true } })).toBe(
      'Showing 38 of 38 videos loaded so far',
    );
    expect(counterText({ ...SNAP, eligibleCount: 0, visibleCount: 0 })).toBe(
      'No videos loaded yet',
    );
    expect(counterText({ ...SNAP, eligibleCount: 1, visibleCount: 1, status: 'paused' })).toBe(
      '1 loaded video · Paused',
    );
    expect(
      counterText({
        ...SNAP,
        hiddenShortsShelfCount: 2,
        filters: { ...NO_FILTERS, hideShorts: true },
      }),
    ).toBe('Showing 38 of 38 videos loaded so far · 2 Shorts shelves hidden');
  });

  it('notes Mixes and playlists that are left unsorted', () => {
    expect(
      counterText({ ...SNAP, eligibleCount: 2, visibleCount: 2, unsortedPlaylistCount: 3 }),
    ).toBe('2 videos loaded so far · 3 Mixes and playlists not sorted');
    expect(
      counterText({
        ...SNAP,
        unsortedPlaylistCount: 1,
        hiddenShortsShelfCount: 2,
        filters: { ...NO_FILTERS, hideShorts: true },
      }),
    ).toBe(
      'Showing 38 of 38 videos loaded so far · 1 Mix or playlist not sorted · 2 Shorts shelves hidden',
    );
  });

  it('adds a scroll hint while active, and the local-only scope otherwise', () => {
    expect(statusLineText(SNAP)).toBe('38 videos loaded so far · Scroll to load more');
    expect(statusLineText({ ...SNAP, eligibleCount: 1, visibleCount: 1 })).toBe(
      '1 video loaded so far · Scroll to load more',
    );
    expect(statusLineText({ ...SNAP, eligibleCount: 0, visibleCount: 0 })).toBe(
      'No videos loaded yet · Local results only',
    );
    expect(statusLineText({ ...SNAP, status: 'paused' })).toBe(
      '38 loaded videos · Paused · Local results only',
    );
  });
});

describe('notices', () => {
  it('matches the spec wording for new results and unknown views', () => {
    expect(notices(state({ newSinceSortCount: 12, sortMode: 'views-desc' }))[0]).toMatchObject({
      text: '12 new videos loaded.',
      action: { type: 'reapply', label: 'Reapply sorting' },
    });
    const viewFilter = state({ filters: { ...NO_FILTERS, minViews: 10 }, unknownViewsCount: 5 });
    expect(notices(viewFilter).map((n) => n.text)).toContain(
      '5 videos have unavailable view counts (shown).',
    );
  });

  it('names the missing dimension for the current sort', () => {
    expect(notices(state({ sortMode: 'date-asc', unknownForSortCount: 1 }))[0]?.text).toBe(
      '1 video has no upload date and is listed last.',
    );
    expect(notices(state({ sortMode: 'duration-asc', unknownForSortCount: 2 }))[0]?.text).toBe(
      '2 videos have no duration and are listed last.',
    );
  });

  it('shows only the error for broken sessions and nothing when inactive', () => {
    expect(notices(state({ status: 'error', newSinceSortCount: 3 }))).toHaveLength(1);
    expect(notices(state({}, { phase: 'inactive' }))).toEqual([]);
    expect(notices(state({}, { phase: 'not-found' }))[0]?.action?.type).toBe('retry');
  });
});

describe('filter chips', () => {
  it('lists, labels and removes conditions; the unknown policy only with a range', () => {
    expect(listActiveFilters({ ...NO_FILTERS, includeUnknown: false })).toEqual([]);
    const criteria: FilterCriteria = {
      ...NO_FILTERS,
      minViews: 10_000,
      maxViews: 1_500_000,
      minDurationSeconds: 60,
      maxDurationSeconds: 5400,
      hideShorts: true,
      hideLive: true,
      hideUpcoming: true,
      includeUnknown: false,
    };
    const keys = listActiveFilters(criteria);
    expect(keys.map((k) => filterChipLabel(k, criteria))).toEqual([
      'At least 10K views',
      'At most 1.5M views',
      'At least 1 minute',
      'At most 90 minutes',
      'No Shorts',
      'No live streams',
      'No upcoming streams',
      'Excluding unknown values',
    ]);
    const cleared = keys.reduce((c, k) => removeFilter(c, k), criteria);
    expect(cleared).toEqual(NO_FILTERS);
  });
});
