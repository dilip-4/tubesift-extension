import { watchNavigation } from '@/youtube/navigation';
import type { SearchSession } from './search-session';

export type LifecycleState =
  | { readonly kind: 'inactive' }
  | { readonly kind: 'waiting'; readonly sessionId: string }
  | { readonly kind: 'not-found'; readonly sessionId: string }
  | { readonly kind: 'active'; readonly sessionId: string; readonly session: SearchSession };

export interface LifecycleDeps {
  readonly win: Window;
  readonly isSupportedUrl: (url: string) => boolean;
  /** Bounded wait for the results list; resolves null on timeout or abort. */
  readonly findResultsList: (signal: AbortSignal) => Promise<Element | null>;
  readonly createSession: (list: Element, sessionId: string) => SearchSession;
  readonly onStateChange: (state: LifecycleState) => void;
  /** Reports unexpected failures without personal data. */
  readonly reportError?: (context: string, error: unknown) => void;
  /**
   * How long to trust an announced navigation (`yt-navigate-start`/`popstate`) to be followed by
   * `yt-navigate-finish` before URL-based fallbacks may start a session again.
   */
  readonly navigationTimeoutMs?: number;
}

const DEFAULT_NAVIGATION_TIMEOUT_MS = 10_000;

/**
 * One search session per supported search-results URL visit. On every navigation the previous
 * session is disposed synchronously (restoring the native page and dropping DOM references)
 * before a new one starts. Initialisation and cleanup are idempotent.
 */
export class SearchLifecycle {
  private sessionCounter = 0;
  private session: SearchSession | null = null;
  private sessionUrl: string | null = null;
  private pending: AbortController | null = null;
  private readonly lifetime = new AbortController();
  /** Set between YouTube announcing a navigation and finishing it (see syncWithUrl). */
  private navigatingUntil = 0;

  constructor(private readonly deps: LifecycleDeps) {}

  start(): void {
    watchNavigation(
      this.deps.win,
      {
        leave: () => {
          this.navigatingUntil =
            Date.now() + (this.deps.navigationTimeoutMs ?? DEFAULT_NAVIGATION_TIMEOUT_MS);
          this.leave();
        },
        enter: (url) => {
          this.navigatingUntil = 0;
          void this.enter(url);
        },
      },
      this.lifetime.signal,
    );
    this.syncWithUrl(this.deps.win.location.href);
  }

  /**
   * Fallback for navigations YouTube did not announce with its own events (e.g. WXT's
   * `wxt:locationchange`). A no-op when the current session already belongs to `url`, and while
   * YouTube is mid-navigation: the URL changes before the new results are stamped into the same
   * list element, so starting then would sort stale cards. `yt-navigate-finish` starts it instead.
   */
  syncWithUrl(url: string): void {
    if (!this.deps.isSupportedUrl(url)) {
      if (this.sessionUrl !== null) this.leave();
      return;
    }
    if (Date.now() < this.navigatingUntil) return;
    if (url !== this.sessionUrl) void this.enter(url);
  }

  /** Starts a fresh session for `url` now (user-initiated: retry or re-enable). */
  restart(url: string): void {
    this.navigatingUntil = 0;
    if (this.deps.isSupportedUrl(url)) void this.enter(url);
    else this.leave();
  }

  /** Disposes the current session (if any) and cancels a pending start. Idempotent. */
  leave(): void {
    this.pending?.abort();
    this.pending = null;
    const hadSession = this.session !== null || this.sessionUrl !== null;
    this.session?.dispose();
    this.session = null;
    this.sessionUrl = null;
    if (hadSession) this.deps.onStateChange({ kind: 'inactive' });
  }

  /** Stops watching navigation and restores the native page. */
  stop(): void {
    this.leave();
    this.lifetime.abort();
  }

  get currentSession(): SearchSession | null {
    return this.session;
  }

  private async enter(url: string): Promise<void> {
    this.leave();
    if (this.lifetime.signal.aborted || !this.deps.isSupportedUrl(url)) return;

    this.sessionCounter += 1;
    const sessionId = `s${String(this.sessionCounter)}`;
    const pending = new AbortController();
    this.pending = pending;
    this.sessionUrl = url;
    this.deps.onStateChange({ kind: 'waiting', sessionId });

    const list = await this.deps.findResultsList(pending.signal);
    if (pending.signal.aborted || this.pending !== pending) return;
    this.pending = null;

    if (!list) {
      this.deps.onStateChange({ kind: 'not-found', sessionId });
      return;
    }
    let session: SearchSession;
    try {
      session = this.deps.createSession(list, sessionId);
      this.session = session;
      session.start();
    } catch (error) {
      this.deps.reportError?.('session start', error);
      this.session?.dispose();
      this.session = null;
      this.deps.onStateChange({ kind: 'not-found', sessionId });
      return;
    }
    this.deps.onStateChange({ kind: 'active', sessionId, session });
  }
}
