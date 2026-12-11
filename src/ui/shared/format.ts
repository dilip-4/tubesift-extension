import type { PageState } from '@/application/page-controller';
import type { SessionSnapshot } from '@/application/search-session';
import type { ActiveFilterKey, FilterCriteria } from '@/core/filtering/filter';
import { hasActiveFilters } from '@/core/filtering/filter';
import { sortDimension, type SortMode } from '@/core/sorting/sort';

const numberFormat = new Intl.NumberFormat('en-US');
const compactFormat = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

export const formatCount = (n: number): string => numberFormat.format(n);

/** "1 video", "24 videos". */
export function plural(n: number, singular: string, pluralForm = `${singular}s`): string {
  return `${formatCount(n)} ${n === 1 ? singular : pluralForm}`;
}

export const SORT_LABELS: Readonly<Record<SortMode, string>> = {
  original: 'YouTube order',
  'views-desc': 'Most viewed',
  'views-asc': 'Least viewed',
  'date-desc': 'Newest',
  'date-asc': 'Oldest',
  'duration-asc': 'Shortest',
  'duration-desc': 'Longest',
};

const DIMENSION_NOUNS = {
  viewCount: 'view count',
  publishedAt: 'upload date',
  durationSeconds: 'duration',
} as const;

export const UNREADABLE_MESSAGE =
  "TubeSift couldn't read the current search results. YouTube may have updated its interface. Your original results have been preserved.";

export const ONBOARDING_MESSAGE =
  'TubeSift sorts and filters only the videos YouTube has loaded so far, not every match for your search. Scroll down to load more, then choose Reapply sorting.';

export const LOCAL_ONLY_EXPLANATION =
  'TubeSift works only with the results YouTube has already loaded on this page. It does not search YouTube for more videos. Everything happens in your browser; nothing is sent anywhere.';

function formatMinutes(seconds: number): string {
  const minutes = Math.round((seconds / 60) * 100) / 100;
  return minutes === 1 ? '1 minute' : `${numberFormat.format(minutes)} minutes`;
}

/** Text for a removable filter chip. */
export function filterChipLabel(key: ActiveFilterKey, criteria: FilterCriteria): string {
  switch (key) {
    case 'minViews':
      return `At least ${compactFormat.format(criteria.minViews ?? 0)} views`;
    case 'maxViews':
      return `At most ${compactFormat.format(criteria.maxViews ?? 0)} views`;
    case 'minDuration':
      return `At least ${formatMinutes(criteria.minDurationSeconds ?? 0)}`;
    case 'maxDuration':
      return `At most ${formatMinutes(criteria.maxDurationSeconds ?? 0)}`;
    case 'hideShorts':
      return 'No Shorts';
    case 'hideLive':
      return 'No live streams';
    case 'hideUpcoming':
      return 'No upcoming streams';
    case 'excludeUnknown':
      return 'Excluding unknown values';
  }
}

/** Main counter line, e.g. "Showing 24 of 38 videos loaded so far". */
export function counterText(snapshot: SessionSnapshot): string {
  const parts = [videoCounterText(snapshot)];
  const playlists = snapshot.unsortedPlaylistCount;
  if (playlists > 0) {
    parts.push(`${plural(playlists, 'Mix or playlist', 'Mixes and playlists')} not sorted`);
  }
  const shelves = snapshot.hiddenShortsShelfCount;
  if (shelves > 0) parts.push(`${plural(shelves, 'Shorts shelf', 'Shorts shelves')} hidden`);
  return parts.join(' · ');
}

function videoCounterText(snapshot: SessionSnapshot): string {
  const { eligibleCount, visibleCount } = snapshot;
  if (eligibleCount === 0) return 'No videos loaded yet';
  if (snapshot.status === 'paused') return `${plural(eligibleCount, 'loaded video')} · Paused`;
  if (visibleCount < eligibleCount || hasActiveFilters(snapshot.filters)) {
    return `Showing ${formatCount(visibleCount)} of ${plural(eligibleCount, 'video')} loaded so far`;
  }
  return `${plural(eligibleCount, 'video')} loaded so far`;
}

/**
 * The full status line under the toolbar. While sorting is active it reminds the user that only
 * loaded videos are included and that scrolling loads more; otherwise it states the local-only scope.
 */
export function statusLineText(snapshot: SessionSnapshot): string {
  const hint =
    snapshot.eligibleCount > 0 && snapshot.status !== 'paused'
      ? 'Scroll to load more'
      : 'Local results only';
  return `${counterText(snapshot)} · ${hint}`;
}

export type NoticeKind = 'info' | 'warning' | 'error';
export type NoticeAction = 'reapply' | 'retry' | 'resume' | 'clear-filters';

export interface Notice {
  readonly id: string;
  readonly kind: NoticeKind;
  readonly text: string;
  readonly action?: { readonly type: NoticeAction; readonly label: string };
}

/**
 * The status messages under the toolbar, most important first. Every number comes from observed
 * data in the snapshot; nothing is estimated.
 */
export function notices(state: PageState): Notice[] {
  if (state.phase === 'not-found') {
    return [
      {
        id: 'not-found',
        kind: 'error',
        text: "TubeSift couldn't find the search results on this page. Your original results have been preserved.",
        action: { type: 'retry', label: 'Try again' },
      },
    ];
  }
  const snapshot = state.session;
  if (state.phase !== 'active' || !snapshot) return [];

  if (snapshot.status === 'error' || snapshot.status === 'unreadable') {
    return [
      {
        id: snapshot.status,
        kind: 'error',
        text: UNREADABLE_MESSAGE,
        action: { type: 'retry', label: 'Try again' },
      },
    ];
  }
  if (snapshot.status === 'paused') {
    return [
      {
        id: 'paused',
        kind: 'info',
        text: 'TubeSift is paused. YouTube’s original results are shown.',
        action: { type: 'resume', label: 'Resume' },
      },
    ];
  }

  const list: Notice[] = [];
  if (snapshot.eligibleCount > 0 && snapshot.visibleCount === 0) {
    list.push({
      id: 'all-filtered',
      kind: 'warning',
      text: 'No loaded videos match your filters.',
      action: { type: 'clear-filters', label: 'Clear filters' },
    });
  }
  if (snapshot.newSinceSortCount > 0) {
    list.push({
      id: 'new-results',
      kind: 'info',
      text: `${plural(snapshot.newSinceSortCount, 'new video')} loaded.`,
      action: { type: 'reapply', label: 'Reapply sorting' },
    });
  }
  const dimension = sortDimension(snapshot.sortMode);
  if (dimension !== null && snapshot.unknownForSortCount > 0) {
    const n = snapshot.unknownForSortCount;
    list.push({
      id: 'unknown-sort',
      kind: 'info',
      text: `${plural(n, 'video')} ${n === 1 ? 'has' : 'have'} no ${DIMENSION_NOUNS[dimension]} and ${n === 1 ? 'is' : 'are'} listed last.`,
    });
  }
  const viewFilterActive = snapshot.filters.minViews !== null || snapshot.filters.maxViews !== null;
  if (viewFilterActive && dimension !== 'viewCount' && snapshot.unknownViewsCount > 0) {
    const n = snapshot.unknownViewsCount;
    list.push({
      id: 'unknown-views',
      kind: 'info',
      text: `${plural(n, 'video')} ${n === 1 ? 'has' : 'have'} unavailable view counts (${snapshot.filters.includeUnknown ? 'shown' : 'hidden'}).`,
    });
  }
  if (!state.localeSupported && snapshot.eligibleCount > 0) {
    list.push({
      id: 'locale',
      kind: 'info',
      text: 'Views and upload dates are only read when YouTube is set to English. Duration sorting and filters still work.',
    });
  }
  return list;
}
