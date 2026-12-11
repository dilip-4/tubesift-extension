import { describe, expect, it } from 'vitest';
import {
  isSortMode,
  SORT_MODES,
  sortDimension,
  sortRecords,
  type SortableMetadata,
  type SortMode,
} from '@/core/sorting/sort';

interface Rec {
  id: string;
  originalIndex: number;
  metadata: SortableMetadata;
}

function rec(id: string, originalIndex: number, metadata: Partial<SortableMetadata> = {}): Rec {
  return {
    id,
    originalIndex,
    metadata: { viewCount: null, publishedAt: null, durationSeconds: null, ...metadata },
  };
}

const ids = (records: readonly Rec[]): string[] => records.map((r) => r.id);

describe('sortRecords — mandatory example (prompt §19.1)', () => {
  const input = [
    rec('A', 0, { viewCount: 100_000 }),
    rec('B', 1, { viewCount: null }),
    rec('C', 2, { viewCount: 0 }),
    rec('D', 3, { viewCount: 5000 }),
  ];

  it('least viewed: C, D, A, B', () => {
    expect(ids(sortRecords(input, 'views-asc'))).toEqual(['C', 'D', 'A', 'B']);
  });

  it('most viewed: A, D, C, B', () => {
    expect(ids(sortRecords(input, 'views-desc'))).toEqual(['A', 'D', 'C', 'B']);
  });
});

describe('sortRecords — general behaviour', () => {
  const input = [
    rec('p', 0, { viewCount: 10, publishedAt: 300, durationSeconds: 60 }),
    rec('q', 1, { viewCount: 30, publishedAt: null, durationSeconds: 600 }),
    rec('r', 2, { viewCount: 20, publishedAt: 100, durationSeconds: null }),
    rec('s', 3, { viewCount: null, publishedAt: 200, durationSeconds: 30 }),
  ];

  it.each<[SortMode, string[]]>([
    ['original', ['p', 'q', 'r', 's']],
    ['views-desc', ['q', 'r', 'p', 's']],
    ['views-asc', ['p', 'r', 'q', 's']],
    ['date-desc', ['p', 's', 'r', 'q']],
    ['date-asc', ['r', 's', 'p', 'q']],
    ['duration-asc', ['s', 'p', 'q', 'r']],
    ['duration-desc', ['q', 'p', 's', 'r']],
  ])('%s', (mode, expected) => {
    expect(ids(sortRecords(input, mode))).toEqual(expected);
  });

  it('is stable for equal values in both directions', () => {
    const equal = [
      rec('a', 0, { viewCount: 5 }),
      rec('b', 1, { viewCount: 5 }),
      rec('c', 2, { viewCount: 9 }),
      rec('d', 3, { viewCount: 5 }),
    ];
    expect(ids(sortRecords(equal, 'views-asc'))).toEqual(['a', 'b', 'd', 'c']);
    expect(ids(sortRecords(equal, 'views-desc'))).toEqual(['c', 'a', 'b', 'd']);
  });

  it('keeps multiple unknowns last in original order, in both directions', () => {
    const withUnknowns = [
      rec('u1', 0),
      rec('k1', 1, { durationSeconds: 10 }),
      rec('u2', 2),
      rec('k2', 3, { durationSeconds: 5 }),
    ];
    expect(ids(sortRecords(withUnknowns, 'duration-asc'))).toEqual(['k2', 'k1', 'u1', 'u2']);
    expect(ids(sortRecords(withUnknowns, 'duration-desc'))).toEqual(['k1', 'k2', 'u1', 'u2']);
  });

  it('never treats unknown as zero', () => {
    const zeroAndUnknown = [rec('unknown', 0), rec('zero', 1, { viewCount: 0 })];
    expect(ids(sortRecords(zeroAndUnknown, 'views-asc'))).toEqual(['zero', 'unknown']);
  });

  it('restores original order from any sorted order', () => {
    const shuffled = [input[3], input[1], input[0], input[2]].filter((r) => r !== undefined);
    expect(ids(sortRecords(shuffled, 'original'))).toEqual(['p', 'q', 'r', 's']);
  });

  it('does not mutate its input', () => {
    const copy = [...input];
    sortRecords(input, 'views-desc');
    expect(input).toEqual(copy);
  });

  it('handles empty input', () => {
    expect(sortRecords([], 'views-desc')).toEqual([]);
  });

  it('handles all-unknown input by keeping original order', () => {
    const unknown = [rec('x', 0), rec('y', 1), rec('z', 2)];
    expect(ids(sortRecords(unknown, 'date-desc'))).toEqual(['x', 'y', 'z']);
  });
});

describe('sort mode helpers', () => {
  it('recognises every sort mode and rejects others', () => {
    for (const mode of SORT_MODES) expect(isSortMode(mode)).toBe(true);
    expect(isSortMode('likes-desc')).toBe(false);
    expect(isSortMode(3)).toBe(false);
    expect(isSortMode(undefined)).toBe(false);
  });

  it('maps modes to their metadata dimension', () => {
    expect(sortDimension('original')).toBeNull();
    expect(sortDimension('views-asc')).toBe('viewCount');
    expect(sortDimension('views-desc')).toBe('viewCount');
    expect(sortDimension('date-asc')).toBe('publishedAt');
    expect(sortDimension('date-desc')).toBe('publishedAt');
    expect(sortDimension('duration-asc')).toBe('durationSeconds');
    expect(sortDimension('duration-desc')).toBe('durationSeconds');
  });
});
