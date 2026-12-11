import type { VideoMetadata } from '../types/metadata';

export const SORT_MODES = [
  'original',
  'views-desc',
  'views-asc',
  'date-desc',
  'date-asc',
  'duration-asc',
  'duration-desc',
] as const;

export type SortMode = (typeof SORT_MODES)[number];

export function isSortMode(value: unknown): value is SortMode {
  return typeof value === 'string' && (SORT_MODES as readonly string[]).includes(value);
}

export type SortableMetadata = Pick<VideoMetadata, 'viewCount' | 'publishedAt' | 'durationSeconds'>;

export interface SortableRecord {
  /** Position in YouTube's original order; the tie-breaker that makes sorting stable. */
  readonly originalIndex: number;
  readonly metadata: SortableMetadata;
}

interface SortKey {
  readonly value: (metadata: SortableMetadata) => number | null;
  /** 1 = ascending, -1 = descending. */
  readonly direction: 1 | -1;
}

function sortKeyFor(mode: Exclude<SortMode, 'original'>): SortKey {
  switch (mode) {
    case 'views-desc':
      return { value: (m) => m.viewCount, direction: -1 };
    case 'views-asc':
      return { value: (m) => m.viewCount, direction: 1 };
    case 'date-desc':
      return { value: (m) => m.publishedAt, direction: -1 };
    case 'date-asc':
      return { value: (m) => m.publishedAt, direction: 1 };
    case 'duration-asc':
      return { value: (m) => m.durationSeconds, direction: 1 };
    case 'duration-desc':
      return { value: (m) => m.durationSeconds, direction: -1 };
  }
}

/**
 * Returns a new array ordered by `mode`.
 *
 * - Stable: equal values keep their original relative order.
 * - Unknown (`null`) values always come last for the selected dimension, in both directions.
 * - `original` restores YouTube's order.
 */
export function sortRecords<T extends SortableRecord>(records: readonly T[], mode: SortMode): T[] {
  const byOriginal = (a: T, b: T): number => a.originalIndex - b.originalIndex;
  if (mode === 'original') return [...records].sort(byOriginal);

  const key = sortKeyFor(mode);
  return [...records].sort((a, b) => {
    const va = key.value(a.metadata);
    const vb = key.value(b.metadata);
    if (va === null || vb === null) {
      if (va === vb) return byOriginal(a, b);
      return va === null ? 1 : -1;
    }
    if (va !== vb) return (va - vb) * key.direction;
    return byOriginal(a, b);
  });
}

/** Which metadata field a sort mode depends on; used to report how many items lack it. */
export function sortDimension(mode: SortMode): keyof SortableMetadata | null {
  switch (mode) {
    case 'original':
      return null;
    case 'views-desc':
    case 'views-asc':
      return 'viewCount';
    case 'date-desc':
    case 'date-asc':
      return 'publishedAt';
    case 'duration-asc':
    case 'duration-desc':
      return 'durationSeconds';
  }
}
