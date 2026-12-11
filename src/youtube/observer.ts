/**
 * Watches the results list for YouTube's own changes (new sections, late metadata, pooled items
 * being hidden or reused) and reports them in batches.
 *
 * Feedback-loop safety: TubeSift only writes the `style` attribute (CSS `order`) and
 * `data-tubesift-*` attributes. Neither is in the attribute filter, so TubeSift's own rendering
 * never re-triggers this observer.
 */
export const OBSERVED_ATTRIBUTES = ['hidden', 'href', 'overlay-style', 'aria-label'] as const;

export interface Scheduler {
  schedule(callback: () => void): () => void;
}

/** Batches bursts of mutations (YouTube stamps a page of results in many small steps). */
export const debounceScheduler = (delayMs: number): Scheduler => ({
  schedule(callback) {
    const handle = setTimeout(callback, delayMs);
    return () => {
      clearTimeout(handle);
    };
  },
});

export class ResultsObserver {
  private readonly observer: MutationObserver;
  private cancelPending: (() => void) | null = null;
  private disconnected = false;

  constructor(
    private readonly list: Element,
    private readonly onChange: () => void,
    private readonly scheduler: Scheduler = debounceScheduler(120),
  ) {
    this.observer = new MutationObserver(() => {
      this.queue();
    });
  }

  start(): void {
    this.observer.observe(this.list, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...OBSERVED_ATTRIBUTES],
    });
  }

  /**
   * Drops queued work. Call this when the caller is about to rescan anyway (e.g. a user action),
   * so the same changes are not processed twice.
   */
  discardPending(): void {
    this.observer.takeRecords();
    if (this.cancelPending) {
      this.cancelPending();
      this.cancelPending = null;
    }
  }

  disconnect(): void {
    this.disconnected = true;
    this.observer.disconnect();
    this.cancelPending?.();
    this.cancelPending = null;
  }

  private queue(): void {
    if (this.disconnected || this.cancelPending) return;
    this.cancelPending = this.scheduler.schedule(() => {
      this.cancelPending = null;
      if (!this.disconnected) this.onChange();
    });
  }
}
