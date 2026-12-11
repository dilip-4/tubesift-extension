import { describe, expect, it } from 'vitest';
import { NO_FILTERS, evaluateFilters } from '@/core/filtering/filter';
import { parseEnglishPublished } from '@/core/normalization/published-date';
import { parseEnglishViewCount } from '@/core/normalization/view-count';
import { SORT_MODES, sortRecords, type SortableMetadata } from '@/core/sorting/sort';

/**
 * Engineering target (prompt §15): sort 200 normalised records within 20 ms.
 * Reports the median of repeated runs so one slow run (GC, JIT warm-up) cannot dominate.
 * Results are printed so they can be recorded in docs/IMPLEMENTATION_STATUS.md.
 */
const RUNS = 50;
const RECORDS = 200;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
}

function makeRecords(count: number): { originalIndex: number; metadata: SortableMetadata }[] {
  // Deterministic pseudo-random data, ~10% unknowns per dimension, many ties.
  let seed = 42;
  const next = (): number => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed / 2_147_483_648;
  };
  return Array.from({ length: count }, (_, originalIndex) => ({
    originalIndex,
    metadata: {
      viewCount: next() < 0.1 ? null : Math.round(next() * 50) * 1000,
      publishedAt: next() < 0.1 ? null : Math.round(next() * 1e12),
      durationSeconds: next() < 0.1 ? null : Math.round(next() * 7200),
    },
  }));
}

describe('core performance', () => {
  it(`sorts ${RECORDS} records within 20 ms (median of ${RUNS}) for every mode`, () => {
    const records = makeRecords(RECORDS);
    const results: Record<string, number> = {};
    for (const mode of SORT_MODES) {
      const timings: number[] = [];
      for (let i = 0; i < RUNS; i++) {
        const start = performance.now();
        sortRecords(records, mode);
        timings.push(performance.now() - start);
      }
      results[mode] = median(timings);
    }
    console.log(
      `[perf] sort ${RECORDS} records, median ms: ${JSON.stringify(
        Object.fromEntries(Object.entries(results).map(([k, v]) => [k, Number(v.toFixed(3))])),
      )}`,
    );
    for (const value of Object.values(results)) expect(value).toBeLessThan(20);
  });

  it(`parses and filters ${RECORDS} items quickly`, () => {
    const viewTexts = ['3.7M', '940K', '881', '1,23,456 views', '447 watching'];
    const dateTexts = ['7y ago', '6mo ago', 'Streamed 2 years ago', 'Jan 5, 2024', 'Yesterday'];
    const timings: number[] = [];
    for (let run = 0; run < RUNS; run++) {
      const start = performance.now();
      const reference = Date.now();
      for (let i = 0; i < RECORDS; i++) {
        const views = parseEnglishViewCount(viewTexts[i % viewTexts.length] ?? '');
        parseEnglishPublished(dateTexts[i % dateTexts.length] ?? '', reference);
        evaluateFilters(
          {
            viewCount: views.value,
            durationSeconds: 600,
            isShort: false,
            isLive: false,
            isUpcoming: false,
          },
          { ...NO_FILTERS, minViews: 1000 },
        );
      }
      timings.push(performance.now() - start);
    }
    const value = median(timings);
    console.log(`[perf] parse+filter ${RECORDS} items, median ms: ${value.toFixed(3)}`);
    expect(value).toBeLessThan(20);
  });
});
