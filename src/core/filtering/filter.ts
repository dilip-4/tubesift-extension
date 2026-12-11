import type { VideoMetadata } from '../types/metadata';

/**
 * Filter configuration. Range bounds are inclusive; `null` means "no bound".
 * Durations are normalised to seconds (the UI accepts minutes).
 */
export interface FilterCriteria {
  readonly minViews: number | null;
  readonly maxViews: number | null;
  readonly minDurationSeconds: number | null;
  readonly maxDurationSeconds: number | null;
  readonly hideShorts: boolean;
  readonly hideLive: boolean;
  readonly hideUpcoming: boolean;
  /** Whether a video with an unknown value passes an active range filter on that dimension. */
  readonly includeUnknown: boolean;
}

export const NO_FILTERS: FilterCriteria = {
  minViews: null,
  maxViews: null,
  minDurationSeconds: null,
  maxDurationSeconds: null,
  hideShorts: false,
  hideLive: false,
  hideUpcoming: false,
  includeUnknown: true,
};

export type FilterReason =
  | 'short'
  | 'live'
  | 'upcoming'
  | 'views-below-min'
  | 'views-above-max'
  | 'views-unknown'
  | 'duration-below-min'
  | 'duration-above-max'
  | 'duration-unknown';

export interface FilterResult {
  readonly visible: boolean;
  /** Every condition the video failed; empty when visible. */
  readonly reasons: readonly FilterReason[];
}

export type FilterableMetadata = Pick<
  VideoMetadata,
  'viewCount' | 'durationSeconds' | 'isShort' | 'isLive' | 'isUpcoming'
>;

/** Applies all enabled conditions with AND semantics. */
export function evaluateFilters(
  metadata: FilterableMetadata,
  criteria: FilterCriteria,
): FilterResult {
  const reasons: FilterReason[] = [];

  if (criteria.hideShorts && metadata.isShort) reasons.push('short');
  if (criteria.hideLive && metadata.isLive) reasons.push('live');
  if (criteria.hideUpcoming && metadata.isUpcoming) reasons.push('upcoming');

  checkRange(
    metadata.viewCount,
    criteria.minViews,
    criteria.maxViews,
    criteria.includeUnknown,
    ['views-below-min', 'views-above-max', 'views-unknown'],
    reasons,
  );
  checkRange(
    metadata.durationSeconds,
    criteria.minDurationSeconds,
    criteria.maxDurationSeconds,
    criteria.includeUnknown,
    ['duration-below-min', 'duration-above-max', 'duration-unknown'],
    reasons,
  );

  return { visible: reasons.length === 0, reasons };
}

function checkRange(
  value: number | null,
  min: number | null,
  max: number | null,
  includeUnknown: boolean,
  [belowReason, aboveReason, unknownReason]: readonly [FilterReason, FilterReason, FilterReason],
  reasons: FilterReason[],
): void {
  if (min === null && max === null) return;
  if (value === null) {
    if (!includeUnknown) reasons.push(unknownReason);
    return;
  }
  if (min !== null && value < min) reasons.push(belowReason);
  if (max !== null && value > max) reasons.push(aboveReason);
}

/** Number of user-visible active conditions (the unknown policy alone is not a condition). */
export function countActiveFilters(criteria: FilterCriteria): number {
  return [
    criteria.minViews !== null,
    criteria.maxViews !== null,
    criteria.minDurationSeconds !== null,
    criteria.maxDurationSeconds !== null,
    criteria.hideShorts,
    criteria.hideLive,
    criteria.hideUpcoming,
  ].filter(Boolean).length;
}

export function hasActiveFilters(criteria: FilterCriteria): boolean {
  return countActiveFilters(criteria) > 0;
}
