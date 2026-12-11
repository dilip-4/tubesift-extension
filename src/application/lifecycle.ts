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
}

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

  constructor(private readonly deps: LifecycleDeps) {}

  start(): void {
    watchNavigation(
      this.deps.win,
      {
        leave: () => {
          this.leave();
        },
        enter: (url) => {
          void this.enter(url);
        },
      },
      this.lifetime.signal,
    );
    this.syncWithUrl(this.deps.win.location.href);
  }

  /**
   * Fallback for navigations YouTube did not announce with its own events (e.g. WXT's
   * `wxt:locationchange`). A no-op when the current session already belongs to `url`.
   */
  syncWithUrl(url: string): void {
    if (!this.deps.isSupportedUrl(url)) {
      if (this.sessionUrl !== null) this.leave();
      return;
    }
    if (url !== this.sessionUrl) void this.enter(url);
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
    const session = this.deps.createSession(list, sessionId);
    this.session = session;
    session.start();
    this.deps.onStateChange({ kind: 'active', sessionId, session });
  }
}
