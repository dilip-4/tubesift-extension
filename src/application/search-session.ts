import { evaluateFilters, NO_FILTERS, type FilterCriteria } from '@/core/filtering/filter';
import { sortDimension, sortRecords, type SortMode } from '@/core/sorting/sort';
import type { ResultsObserver } from '@/youtube/observer';
import type { OccurrenceRegistry, ResultOccurrence } from '@/youtube/registry';
import type { ResultsRenderer } from '@/youtube/renderer';

export type SessionStatus = 'ready' | 'paused' | 'unreadable' | 'error' | 'disposed';

/** Everything the UI needs to describe the current state. Counts reflect observed data only. */
export interface SessionSnapshot {
  readonly status: SessionStatus;
  readonly sortMode: SortMode;
  readonly filters: FilterCriteria;
  /** Videos TubeSift can sort and filter among the loaded results. */
  readonly eligibleCount: number;
  /** Eligible videos currently shown. */
  readonly visibleCount: number;
  /** Eligible videos missing the value the current sort uses (they are placed last). */
  readonly unknownForSortCount: number;
  /** Eligible videos lacking a view count (shown when a view filter or view sort is active). */
  readonly unknownViewsCount: number;
  /** Videos loaded after the current sort was applied; they are not in sorted order yet. */
  readonly newSinceSortCount: number;
  readonly hiddenShortsShelfCount: number;
  /** Mixes and playlists among the loaded results; they are left in place, not sorted. */
  readonly unsortedPlaylistCount: number;
}

export interface SearchSessionOptions {
  readonly initialSort: SortMode;
  readonly initialFilters: FilterCriteria;
  /** Re-sort automatically when YouTube loads more results. */
  readonly autoReapply: boolean;
  readonly startPaused: boolean;
  /** Whether this browser can render the visual sort (see supportsVisualSort). */
  readonly canSort: boolean;
  /**
   * Right after a search YouTube stamps results in several steps. Until the user issues a command,
   * results that appear within this many milliseconds of start are sorted in as well, so a
   * default sort covers the first page instead of reporting it as "new". 0 disables this.
   */
  readonly settleMs?: number;
}

export interface SearchSessionDeps {
  readonly list: Element;
  readonly registry: OccurrenceRegistry;
  readonly renderer: ResultsRenderer;
  readonly createObserver: (onChange: () => void) => ResultsObserver;
  /** Reports unexpected failures without personal data (no titles, URLs or queries). */
  readonly reportError: (context: string, error: unknown) => void;
  /** Clock for the settle window; defaults to `performance.now`. */
  readonly now?: () => number;
}

type Listener = (snapshot: SessionSnapshot) => void;

/**
 * Coordinates one search session: user commands, YouTube's incremental loading and rendering.
 * All page writes go through the renderer, so `dispose()` (and `pause()`) always restore the
 * native page. If rendering throws, TubeSift rolls back its changes and reports `error`.
 */
export class SearchSession {
  private sortMode: SortMode;
  private filters: FilterCriteria;
  private paused: boolean;
  private autoReapply: boolean;
  private status: SessionStatus = 'ready';
  private settleUntil = 0;
  private userActed = false;

  /** The sorted sequence last applied (occurrence ids), used to keep order stable on updates. */
  private sortedIds: readonly string[] = [];
  private items: readonly ResultOccurrence[] = [];
  private newSinceSort = new Set<string>();
  private readonly listeners = new Set<Listener>();
  private readonly observer: ResultsObserver;

  constructor(
    private readonly deps: SearchSessionDeps,
    private readonly options: SearchSessionOptions,
  ) {
    this.sortMode = options.canSort ? options.initialSort : 'original';
    this.filters = options.initialFilters;
    this.paused = options.startPaused;
    this.autoReapply = options.autoReapply;
    this.observer = deps.createObserver(() => {
      this.onPageChanged();
    });
  }

  start(): void {
    this.settleUntil = this.now() + (this.options.settleMs ?? 0);
    this.deps.renderer.installStyles();
    this.observer.start();
    this.render({ resort: true });
  }

  // ---- User commands -------------------------------------------------------------------------

  setSort(mode: SortMode): void {
    this.userActed = true;
    this.sortMode = this.options.canSort ? mode : 'original';
    this.render({ resort: true });
  }

  applyFilters(filters: FilterCriteria): void {
    this.userActed = true;
    this.filters = filters;
    this.render({ resort: false });
  }

  /** Removes filters, keeps the sort. */
  clearFilters(): void {
    this.applyFilters(NO_FILTERS);
  }

  /** Restores YouTube's order, keeps filters. */
  originalOrder(): void {
    this.setSort('original');
  }

  /** Restores YouTube's order and removes all filters. */
  resetAll(): void {
    this.userActed = true;
    this.sortMode = 'original';
    this.filters = NO_FILTERS;
    this.render({ resort: true });
  }

  /** Re-sorts including results loaded since the last sort. */
  reapply(): void {
    this.userActed = true;
    this.render({ resort: true });
  }

  /** Shows the native page without forgetting the current sort and filters. */
  pause(): void {
    this.userActed = true;
    this.paused = true;
    this.render({ resort: false });
  }

  resume(): void {
    this.userActed = true;
    this.paused = false;
    this.render({ resort: true });
  }

  setAutoReapply(enabled: boolean): void {
    this.autoReapply = enabled;
  }

  /** Restores the native page and releases every DOM reference. Idempotent. */
  dispose(): void {
    if (this.status === 'disposed') return;
    this.status = 'disposed';
    this.observer.disconnect();
    this.deps.renderer.clear();
    this.items = [];
    this.sortedIds = [];
    this.newSinceSort.clear();
    this.emit();
    this.listeners.clear();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  snapshot(): SessionSnapshot {
    const videos = this.items.filter(isVideo);
    const dimension = sortDimension(this.sortMode);
    const hiddenIds = this.paused ? new Set<string>() : this.hiddenVideoIds(videos);
    return {
      status: this.status,
      sortMode: this.sortMode,
      filters: this.filters,
      eligibleCount: videos.length,
      visibleCount: videos.length - hiddenIds.size,
      unknownForSortCount:
        dimension === null ? 0 : videos.filter((v) => v.metadata[dimension] === null).length,
      unknownViewsCount: videos.filter((v) => v.metadata.viewCount === null).length,
      newSinceSortCount: this.newSinceSort.size,
      hiddenShortsShelfCount:
        this.paused || !this.filters.hideShorts
          ? 0
          : this.items.filter((i) => i.kind === 'shorts-shelf').length,
      unsortedPlaylistCount: this.paused
        ? 0
        : this.items.filter((i) => i.kind === 'playlist').length,
    };
  }

  // ---- Internals -----------------------------------------------------------------------------

  private now(): number {
    return (this.deps.now ?? (() => performance.now()))();
  }

  private onPageChanged(): void {
    if (this.status === 'disposed') return;
    if (!this.deps.list.isConnected) {
      // YouTube replaced the whole results list; the lifecycle manager starts a new session.
      this.dispose();
      return;
    }
    const settling = !this.userActed && this.now() < this.settleUntil;
    const resort = (this.autoReapply || settling) && this.sortMode !== 'original';
    this.render({ resort, fromPageChange: true });
  }

  private render({
    resort,
    fromPageChange = false,
  }: {
    resort: boolean;
    fromPageChange?: boolean;
  }): void {
    if (this.status === 'disposed') return;
    if (!this.deps.list.isConnected) {
      // YouTube replaced the whole results list; the owner starts a new session.
      this.dispose();
      return;
    }
    if (!fromPageChange) this.observer.discardPending();
    try {
      const scan = this.deps.registry.scan(this.deps.list);
      this.items = scan.items;
      const videos = this.items.filter(isVideo);

      if (this.paused) {
        this.deps.renderer.clear();
        this.status = 'paused';
        this.emit();
        return;
      }

      if (resort) {
        this.sortedIds =
          this.sortMode === 'original'
            ? []
            : sortRecords(videos, this.sortMode).map((video) => video.id);
        this.newSinceSort.clear();
      } else if (this.sortMode !== 'original') {
        for (const added of scan.added) {
          if (added.kind === 'video') this.newSinceSort.add(added.id);
        }
      }

      this.deps.renderer.applyOrder(this.deps.list, this.orderAssignments());
      this.deps.renderer.applyHidden(this.hiddenElements(videos));

      // Items exist but none is a recognisable video: YouTube's markup has probably changed.
      this.status =
        videos.length === 0 && this.items.some((i) => i.kind === 'unknown')
          ? 'unreadable'
          : 'ready';
    } catch (error) {
      this.deps.reportError('render', error);
      try {
        this.deps.renderer.clear();
      } catch (rollbackError) {
        this.deps.reportError('rollback', rollbackError);
      }
      this.status = 'error';
    }
    this.emit();
  }

  /**
   * Places the sorted videos into the slots (default orders) that those same videos occupy
   * natively. Non-video items keep their own slots, so sponsored results, shelves, playlists and
   * channels never move. Videos loaded after the sort keep their native place at the end.
   */
  private orderAssignments(): Map<Element, number> {
    const assignments = new Map<Element, number>();
    if (this.sortMode === 'original' || this.sortedIds.length === 0) return assignments;

    const byId = new Map(this.items.filter(isVideo).map((video) => [video.id, video]));
    const sorted = this.sortedIds
      .map((id) => byId.get(id))
      .filter((video): video is VideoOccurrence => video !== undefined);
    const slots = sorted.map((video) => video.defaultOrder).sort((a, b) => a - b);
    sorted.forEach((video, index) => {
      const slot = slots[index];
      if (slot !== undefined) assignments.set(video.element, slot);
    });
    return assignments;
  }

  private hiddenVideoIds(videos: readonly VideoOccurrence[]): Set<string> {
    return new Set(
      videos.filter((v) => !evaluateFilters(v.metadata, this.filters).visible).map((v) => v.id),
    );
  }

  private hiddenElements(videos: readonly VideoOccurrence[]): Set<Element> {
    const hiddenIds = this.hiddenVideoIds(videos);
    const elements = new Set(videos.filter((v) => hiddenIds.has(v.id)).map((v) => v.element));
    if (this.filters.hideShorts) {
      for (const item of this.items) if (item.kind === 'shorts-shelf') elements.add(item.element);
    }
    return elements;
  }

  private emit(): void {
    const snapshot = this.snapshot();
    for (const listener of this.listeners) listener(snapshot);
  }
}

type VideoOccurrence = ResultOccurrence & {
  readonly metadata: NonNullable<ResultOccurrence['metadata']>;
};

function isVideo(item: ResultOccurrence): item is VideoOccurrence {
  return item.kind === 'video' && item.metadata !== null;
}
