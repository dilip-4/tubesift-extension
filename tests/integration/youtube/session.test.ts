import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SearchSession, type SearchSessionOptions } from '@/application/search-session';
import { NO_FILTERS } from '@/core/filtering/filter';
import { englishParser } from '@/core/normalization/locale';
import { ResultsObserver, type Scheduler } from '@/youtube/observer';
import { OccurrenceRegistry } from '@/youtube/registry';
import { ACTIVE_ATTR, HIDDEN_ATTR, ResultsRenderer, resultsStylesheet } from '@/youtube/renderer';
import {
  adSlot,
  appendSection,
  channel,
  continuation,
  lockupMix,
  lockupPlaylist,
  lockupVideo,
  mount,
  playlist,
  promotedVideo,
  searchPage,
  section,
  shortsShelf,
  unknownItem,
  video,
  visualVideoIds,
} from '../../fixtures/youtube-dom';

const REF = Date.UTC(2026, 11, 11);

/** Collects scheduled observer callbacks so tests decide exactly when "later" happens. */
class ManualScheduler implements Scheduler {
  private queue: (() => void)[] = [];
  schedule(callback: () => void): () => void {
    this.queue.push(callback);
    return () => {
      this.queue = this.queue.filter((c) => c !== callback);
    };
  }
  /** Lets MutationObserver deliver records, then runs the batched callbacks. */
  async flush(): Promise<void> {
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    const pending = this.queue;
    this.queue = [];
    for (const callback of pending) callback();
  }
}

const page = (): string =>
  searchPage([
    section([
      video({ id: 'vid0000000A', meta: ['100K', '2y ago'], duration: '10:00' }),
      adSlot(),
      video({ id: 'vid0000000B', meta: ['5', '1d ago'], duration: '45:00' }),
      playlist('playlist001'),
      video({ id: 'vid0000000C', meta: [], duration: '1:00' }), // unknown views
      shortsShelf(['short000001', 'short000002']),
      video({ id: 'vid0000000D', meta: ['0 views', '3w ago'] }), // 0 views, unknown duration
    ]),
    section([
      channel('somechannel'),
      video({ id: 'vid0000000E', meta: ['2.5M', '5y ago'], duration: '1:30:00' }),
      promotedVideo(),
      video({ id: 'vid0000000F', meta: ['447 watching'], live: true }),
      unknownItem(),
    ]),
    continuation(),
  ]);

interface Harness {
  list: Element;
  session: SearchSession;
  renderer: ResultsRenderer;
  scheduler: ManualScheduler;
  errors: unknown[];
}

function setup(options: Partial<SearchSessionOptions> = {}, markup = page()): Harness {
  const list = mount(markup);
  const scheduler = new ManualScheduler();
  const renderer = new ResultsRenderer(document);
  const errors: unknown[] = [];
  const session = new SearchSession(
    {
      list,
      registry: new OccurrenceRegistry('s1', englishParser, REF),
      renderer,
      createObserver: (onChange) => new ResultsObserver(list, onChange, scheduler),
      reportError: (_context, error) => errors.push(error),
    },
    {
      initialSort: 'original',
      initialFilters: NO_FILTERS,
      autoReapply: false,
      startPaused: false,
      canSort: true,
      ...options,
    },
  );
  session.start();
  return { list, session, renderer, scheduler, errors };
}

const ORIGINAL = [
  'vid0000000A',
  'vid0000000B',
  'vid0000000C',
  'vid0000000D',
  'vid0000000E',
  'vid0000000F',
];

describe('SearchSession — sorting', () => {
  let h: Harness;
  let pristine: string;
  beforeEach(() => {
    h = setup();
    pristine = document.body.innerHTML;
  });

  it('starts without touching the page in original order', () => {
    expect(visualVideoIds(h.list)).toEqual(ORIGINAL);
    // Only the extension stylesheet is added (in <head>); the results DOM is unchanged.
    expect(document.body.innerHTML).toBe(pristine);
    expect(h.session.snapshot()).toMatchObject({
      status: 'ready',
      eligibleCount: 6,
      visibleCount: 6,
    });
  });

  it('sorts most viewed first across sections, unknowns last', () => {
    h.session.setSort('views-desc');
    expect(visualVideoIds(h.list)).toEqual([
      'vid0000000E', // 2.5M
      'vid0000000A', // 100K
      'vid0000000B', // 5
      'vid0000000D', // 0
      'vid0000000C', // unknown
      'vid0000000F', // live: unknown views
    ]);
    expect(h.list.hasAttribute(ACTIVE_ATTR)).toBe(true);
    expect(h.session.snapshot().unknownForSortCount).toBe(2);
  });

  it('sorts least viewed first with unknowns still last', () => {
    h.session.setSort('views-asc');
    expect(visualVideoIds(h.list)).toEqual([
      'vid0000000D',
      'vid0000000B',
      'vid0000000A',
      'vid0000000E',
      'vid0000000C',
      'vid0000000F',
    ]);
  });

  it('sorts by duration and by date', () => {
    h.session.setSort('duration-asc');
    expect(visualVideoIds(h.list)).toEqual([
      'vid0000000C', // 1:00
      'vid0000000A', // 10:00
      'vid0000000B', // 45:00
      'vid0000000E', // 1:30:00
      'vid0000000D', // unknown
      'vid0000000F', // live
    ]);
    h.session.setSort('date-desc');
    expect(visualVideoIds(h.list)).toEqual([
      'vid0000000B', // 1d
      'vid0000000D', // 3w
      'vid0000000A', // 2y
      'vid0000000E', // 5y
      'vid0000000C', // unknown
      'vid0000000F', // unknown
    ]);
  });

  it('never writes to sponsored, playlist, channel, shelf, unknown or continuation elements', () => {
    const untouched = h.list.querySelectorAll(
      'ytd-ad-slot-renderer, ytd-search-pyv-renderer, yt-lockup-view-model, ytd-channel-renderer, grid-shelf-view-model, ytd-future-experiment-renderer, ytd-continuation-item-renderer',
    );
    const before = [...untouched].map((e) => e.outerHTML);
    h.session.setSort('views-desc');
    h.session.applyFilters({ ...NO_FILTERS, minViews: 1_000_000, includeUnknown: false });
    expect([...untouched].map((e) => e.outerHTML)).toEqual(before);
  });

  it('sorted videos only occupy slots that videos occupied natively', () => {
    h.session.setSort('views-desc');
    const videoSlots = [...h.list.querySelectorAll('ytd-video-renderer[style]')]
      .map((v) => Number((v as HTMLElement).style.order))
      .sort((a, b) => a - b);
    // Video positions: section 1 children 1,3,5,7 and section 2 children 2,4.
    expect(videoSlots).toEqual([10_101, 10_103, 10_105, 10_107, 20_102, 20_104]);
  });

  it('restores original order exactly and keeps filters', () => {
    h.session.applyFilters({ ...NO_FILTERS, hideLive: true });
    h.session.setSort('views-desc');
    h.session.originalOrder();
    expect(visualVideoIds(h.list)).toEqual(ORIGINAL.filter((id) => id !== 'vid0000000F'));
    expect(h.list.hasAttribute(ACTIVE_ATTR)).toBe(false);
    expect(h.session.snapshot().filters.hideLive).toBe(true);
  });

  it('ignores sort requests when the browser cannot render them', () => {
    const limited = setup({ canSort: false });
    limited.session.setSort('views-desc');
    expect(limited.session.snapshot().sortMode).toBe('original');
    expect(limited.list.hasAttribute(ACTIVE_ATTR)).toBe(false);
  });
});

describe('resultsStylesheet', () => {
  // jsdom has no layout; tests/e2e covers the visible result with a hidden section.
  it('never flattens, and so never reveals, a section YouTube has hidden', () => {
    const flattened = resultsStylesheet()
      .split('\n')
      .filter((rule) => rule.includes('display: contents'));
    expect(flattened).toHaveLength(2);
    for (const rule of flattened) {
      expect(rule).toContain('ytd-item-section-renderer:not([hidden])');
    }
  });
});

describe('SearchSession — newer lockup layout', () => {
  it('reports unreadable results when YouTube changes its video links', () => {
    const changed = lockupVideo({ id: 'lock000000A' }).replaceAll('"/watch?v=', '"/v2/video/');
    const h = setup({}, searchPage([section([changed])]));
    expect(h.session.snapshot()).toMatchObject({
      status: 'unreadable',
      eligibleCount: 0,
      unsortedPlaylistCount: 0,
    });
  });

  it('does not report an error or a playlist for cards YouTube is still filling in', () => {
    const empty = '<yt-lockup-view-model><div></div></yt-lockup-view-model>';
    const h = setup({}, searchPage([section([empty])]));
    expect(h.session.snapshot()).toMatchObject({ status: 'ready', unsortedPlaylistCount: 0 });
  });

  const lockupPage = (): string =>
    searchPage([
      section([
        lockupVideo({
          id: 'lock000000A',
          meta: ['476K', '8h ago'],
          duration: '15:13',
          newBadge: true,
        }),
        shortsShelf(['short000001']),
        lockupVideo({ id: 'lock000000B', meta: ['48K', '4h ago'], duration: '3:10' }),
        lockupPlaylist('playlist001'),
        lockupMix('mixmixmix01'),
        lockupVideo({ id: 'lock000000C', meta: ['2.1M', '2y ago'], duration: '1:02:00' }),
        lockupVideo({ id: 'lock000000D', meta: [], duration: '9:00' }),
      ]),
      continuation(),
    ]);

  it('sorts lockup videos and keeps the playlist and Shorts shelf in place', () => {
    const h = setup({}, lockupPage());
    expect(h.session.snapshot()).toMatchObject({
      status: 'ready',
      eligibleCount: 4,
      unsortedPlaylistCount: 2,
    });
    h.session.setSort('date-desc');
    expect(visualVideoIds(h.list)).toEqual([
      'lock000000B',
      'lock000000A',
      'lock000000C',
      'lock000000D',
    ]);
    h.session.setSort('date-asc');
    expect(visualVideoIds(h.list)).toEqual([
      'lock000000C',
      'lock000000A',
      'lock000000B',
      'lock000000D',
    ]);
    h.session.setSort('views-desc');
    expect(visualVideoIds(h.list)).toEqual([
      'lock000000C',
      'lock000000A',
      'lock000000B',
      'lock000000D',
    ]);
    const playlistEl = h.list.querySelector('.content-id-PLsynthetic')?.parentElement;
    expect(playlistEl?.getAttribute('style') ?? '').not.toContain('order');
    const mixEl = h.list.querySelector('.content-id-RDmixmixmix01')?.parentElement;
    expect(mixEl?.getAttribute('style') ?? '').not.toContain('order');
    h.session.pause();
    expect(h.session.snapshot().unsortedPlaylistCount).toBe(0);
    expect(
      h.list.querySelector('grid-shelf-view-model')?.getAttribute('style') ?? '',
    ).not.toContain('order');
  });

  it('filters lockup videos by duration and restores them exactly', () => {
    const h = setup({}, lockupPage());
    const before = h.list.innerHTML;
    h.session.applyFilters({ ...NO_FILTERS, minDurationSeconds: 600 });
    expect(h.session.snapshot().visibleCount).toBe(2);
    h.session.resetAll();
    h.session.dispose();
    expect(h.list.innerHTML).toBe(before);
  });
});

describe('SearchSession — filtering', () => {
  it('applies combined filters with AND semantics', () => {
    const h = setup();
    h.session.applyFilters({
      ...NO_FILTERS,
      minViews: 1,
      maxDurationSeconds: 60 * 60,
      hideLive: true,
      includeUnknown: false,
    });
    // A: 100K, 10min ✓ · B: 5, 45min ✓ · C: unknown views ✗ · D: 0 views ✗ · E: 1h30 ✗ · F: live ✗
    expect(visualVideoIds(h.list)).toEqual(['vid0000000A', 'vid0000000B']);
    expect(h.session.snapshot()).toMatchObject({ eligibleCount: 6, visibleCount: 2 });
  });

  it('includes unknown values when the policy allows it', () => {
    const h = setup();
    h.session.applyFilters({ ...NO_FILTERS, minViews: 1, includeUnknown: true });
    expect(visualVideoIds(h.list)).toEqual([
      'vid0000000A',
      'vid0000000B',
      'vid0000000C',
      'vid0000000E',
      'vid0000000F',
    ]);
  });

  it('hides confident Shorts shelves only with Hide Shorts', () => {
    const h = setup();
    const shelf = h.list.querySelector('grid-shelf-view-model');
    h.session.applyFilters({ ...NO_FILTERS, hideShorts: true });
    expect(shelf?.hasAttribute(HIDDEN_ATTR)).toBe(true);
    expect(h.session.snapshot().hiddenShortsShelfCount).toBe(1);
    h.session.clearFilters();
    expect(shelf?.hasAttribute(HIDDEN_ATTR)).toBe(false);
  });

  it('clear filters keeps the sort; reset all removes both', () => {
    const h = setup();
    h.session.setSort('views-desc');
    h.session.applyFilters({ ...NO_FILTERS, hideLive: true });
    h.session.clearFilters();
    expect(h.session.snapshot()).toMatchObject({ sortMode: 'views-desc', visibleCount: 6 });
    h.session.applyFilters({ ...NO_FILTERS, hideLive: true });
    h.session.resetAll();
    expect(h.session.snapshot()).toMatchObject({ sortMode: 'original', filters: NO_FILTERS });
    expect(visualVideoIds(h.list)).toEqual(ORIGINAL);
  });

  it('reports when every video is filtered out', () => {
    const h = setup();
    h.session.applyFilters({ ...NO_FILTERS, minViews: 1e11 });
    expect(h.session.snapshot()).toMatchObject({ eligibleCount: 6, visibleCount: 2 }); // unknown views included
    h.session.applyFilters({ ...NO_FILTERS, minViews: 1e11, includeUnknown: false });
    expect(h.session.snapshot().visibleCount).toBe(0);
  });
});

describe('SearchSession — restoration', () => {
  it('pause restores the native page; resume reapplies the same sort and filters', () => {
    const h = setup();
    const pristine = document.body.innerHTML;
    h.session.setSort('views-desc');
    h.session.applyFilters({ ...NO_FILTERS, hideLive: true, hideShorts: true });
    h.session.pause();
    expect(document.body.innerHTML).toBe(pristine);
    expect(h.session.snapshot()).toMatchObject({ status: 'paused', sortMode: 'views-desc' });
    h.session.resume();
    expect(visualVideoIds(h.list)[0]).toBe('vid0000000E');
    expect(h.list.querySelectorAll(`[${HIDDEN_ATTR}]`)).toHaveLength(2);
  });

  it('dispose leaves the results DOM byte-identical to the original', () => {
    const h = setup();
    const pristine = document.body.innerHTML;
    h.session.setSort('duration-desc');
    h.session.applyFilters({ ...NO_FILTERS, hideShorts: true, minViews: 10 });
    expect(document.body.innerHTML).not.toBe(pristine);
    h.session.dispose();
    expect(document.body.innerHTML).toBe(pristine);
  });

  it('restore operations are idempotent', () => {
    const h = setup();
    const pristine = document.body.innerHTML;
    h.session.setSort('views-asc');
    h.session.originalOrder();
    h.session.originalOrder();
    h.session.resetAll();
    h.session.resetAll();
    h.session.pause();
    h.session.pause();
    expect(document.body.innerHTML).toBe(pristine);
    h.session.dispose();
    h.session.dispose();
    expect(document.body.innerHTML).toBe(pristine);
  });

  it('preserves pre-existing inline styles when restoring', () => {
    const h = setup(
      {},
      searchPage([
        section([
          video({ id: 'styled00001', meta: ['1'] }).replace(
            '<ytd-video-renderer class="style-scope ytd-item-section-renderer"',
            '<ytd-video-renderer class="style-scope ytd-item-section-renderer" style="color: red;"',
          ),
          video({ id: 'plain000001', meta: ['2'] }),
        ]),
      ]),
    );
    const pristine = document.body.innerHTML;
    h.session.setSort('views-desc');
    expect(h.list.querySelector('ytd-video-renderer')?.getAttribute('style')).toContain('order');
    h.session.dispose();
    expect(document.body.innerHTML).toBe(pristine);
  });

  it('rolls back and reports an error if rendering fails', () => {
    const h = setup();
    const pristine = document.body.innerHTML;
    h.session.applyFilters({ ...NO_FILTERS, hideLive: true });
    vi.spyOn(h.renderer, 'applyOrder').mockImplementationOnce(() => {
      throw new Error('simulated DOM failure');
    });
    h.session.setSort('views-desc');
    expect(h.session.snapshot().status).toBe('error');
    expect(h.errors).toHaveLength(1);
    expect(document.body.innerHTML).toBe(pristine);
  });

  it('reports unreadable results when nothing is recognisable', () => {
    const h = setup({}, searchPage([section([unknownItem(), unknownItem()])]));
    expect(h.session.snapshot()).toMatchObject({ status: 'unreadable', eligibleCount: 0 });
  });
});

describe('SearchSession — dynamic results', () => {
  it('disposes on the next command if the list was detached, restoring nothing stale', () => {
    const h = setup();
    h.session.setSort('views-desc');
    h.list.remove();
    h.session.setSort('views-asc');
    expect(h.session.snapshot().status).toBe('disposed');
    expect(h.list.querySelector('[style*="order"]')).toBeNull();
  });

  it('detects new results without reordering them, then reapplies on request', async () => {
    const h = setup();
    h.session.setSort('views-desc');
    appendSection(h.list, [
      video({ id: 'newvideo001', meta: ['9M'] }),
      video({ id: 'newvideo002', meta: ['1'] }),
    ]);
    await h.scheduler.flush();

    const snapshot = h.session.snapshot();
    expect(snapshot).toMatchObject({ eligibleCount: 8, newSinceSortCount: 2 });
    // New videos stay at their native place after the sorted ones.
    expect(visualVideoIds(h.list).slice(-2)).toEqual(['newvideo001', 'newvideo002']);

    h.session.reapply();
    expect(visualVideoIds(h.list)[0]).toBe('newvideo001');
    expect(h.session.snapshot().newSinceSortCount).toBe(0);
  });

  it('applies active filters to new results immediately', async () => {
    const h = setup();
    h.session.applyFilters({ ...NO_FILTERS, hideLive: true, hideShorts: true });
    appendSection(h.list, [
      video({ id: 'newlive0001', meta: ['3 watching'], live: true }),
      shortsShelf(['short000003']),
    ]);
    await h.scheduler.flush();
    expect(h.list.querySelectorAll(`[${HIDDEN_ATTR}]`)).toHaveLength(4);
  });

  it('re-sorts automatically when autoReapply is enabled', async () => {
    const h = setup({ autoReapply: true, initialSort: 'views-desc' });
    appendSection(h.list, [video({ id: 'newvideo003', meta: ['50M'] })]);
    await h.scheduler.flush();
    expect(visualVideoIds(h.list)[0]).toBe('newvideo003');
    expect(h.session.snapshot().newSinceSortCount).toBe(0);
  });

  it('does not react to its own DOM writes (no feedback loop)', async () => {
    const h = setup();
    const listener = vi.fn();
    h.session.subscribe(listener);
    listener.mockClear();
    h.session.setSort('views-desc');
    h.session.applyFilters({ ...NO_FILTERS, hideLive: true });
    expect(listener).toHaveBeenCalledTimes(2);
    await h.scheduler.flush();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('keeps the continuation loader untouched so YouTube can keep loading', async () => {
    const h = setup();
    h.session.setSort('views-desc');
    h.session.applyFilters({ ...NO_FILTERS, minViews: 1e9, includeUnknown: false });
    const cont = h.list.querySelector('ytd-continuation-item-renderer');
    expect(cont?.hasAttribute(HIDDEN_ATTR)).toBe(false);
    expect(cont?.getAttribute('style')).toBeNull();
    await h.scheduler.flush();
  });

  it('disposes itself if YouTube replaces the results list', async () => {
    const h = setup();
    h.session.setSort('views-desc');
    h.list.closest('ytd-section-list-renderer')?.remove();
    // Removing the list's ancestor detaches the observed subtree; simulate the batched callback.
    h.list.append(document.createElement('div'));
    await h.scheduler.flush();
    expect(h.session.snapshot().status).toBe('disposed');
  });
});

describe('SearchSession — snapshot subscription', () => {
  it('notifies subscribers and stops after unsubscribe', () => {
    const h = setup();
    const listener = vi.fn();
    const unsubscribe = h.session.subscribe(listener);
    expect(listener).toHaveBeenCalledTimes(1);
    h.session.setSort('date-asc');
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    h.session.setSort('date-desc');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('counts unknown views for the result counter', () => {
    const h = setup();
    expect(h.session.snapshot().unknownViewsCount).toBe(2);
  });
});
