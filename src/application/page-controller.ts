import {
  countActiveFilters,
  NO_FILTERS,
  removeFilter,
  type ActiveFilterKey,
  type FilterCriteria,
} from '@/core/filtering/filter';
import type { Settings } from '@/core/settings/schema';
import type { SortMode } from '@/core/sorting/sort';
import type { SettingsStore } from '@/storage/settings-store';
import { SearchLifecycle, type LifecycleState } from './lifecycle';
import type { SearchSession, SearchSessionOptions, SessionSnapshot } from './search-session';

export type PagePhase = LifecycleState['kind'];

/** Everything the toolbar renders. Immutable; a new object is published on every change. */
export interface PageState {
  readonly phase: PagePhase;
  /** Present while a session is active. */
  readonly session: SessionSnapshot | null;
  readonly settings: Settings;
  readonly showOnboarding: boolean;
  /** False when the page language is not one TubeSift can read views and dates in. */
  readonly localeSupported: boolean;
  readonly canSort: boolean;
}

export interface PageControllerDeps {
  readonly win: Window;
  readonly store: SettingsStore;
  readonly isSupportedUrl: (url: string) => boolean;
  readonly findResultsList: (signal: AbortSignal) => Promise<Element | null>;
  readonly createSession: (
    list: Element,
    sessionId: string,
    options: SearchSessionOptions,
  ) => SearchSession;
  readonly canSort: boolean;
  readonly localeSupported: () => boolean;
  /** See SearchSessionOptions.settleMs. */
  readonly settleMs: number;
  /** Reports unexpected failures without personal data. */
  readonly reportError?: (context: string, error: unknown) => void;
}

type Listener = (state: PageState) => void;

/**
 * Connects stored preferences, SPA navigation and the current search session, and exposes the
 * commands the toolbar offers. Per-search state (sort, filters, pause) lives only in the session;
 * only global preferences (and, if the user opted in, the last filters) are persisted.
 */
export class PageController {
  private state: PageState;
  private readonly lifecycle: SearchLifecycle;
  private readonly listeners = new Set<Listener>();
  private session: SearchSession | null = null;
  private unsubscribeSession: (() => void) | null = null;
  private unsubscribeStore: (() => void) | null = null;

  constructor(private readonly deps: PageControllerDeps) {
    this.state = {
      phase: 'inactive',
      session: null,
      settings: deps.store.settings,
      showOnboarding: false,
      localeSupported: deps.localeSupported(),
      canSort: deps.canSort,
    };
    this.lifecycle = new SearchLifecycle({
      win: deps.win,
      isSupportedUrl: (url) => this.state.settings.enabled && deps.isSupportedUrl(url),
      findResultsList: deps.findResultsList,
      createSession: (list, sessionId) => {
        const settings = this.state.settings;
        return deps.createSession(list, sessionId, {
          initialSort: settings.defaultSort,
          initialFilters:
            settings.rememberFilters && settings.lastFilters ? settings.lastFilters : NO_FILTERS,
          autoReapply: settings.autoReapply,
          startPaused: false,
          canSort: deps.canSort,
          settleMs: deps.settleMs,
        });
      },
      onStateChange: (lifecycleState) => {
        this.onLifecycle(lifecycleState);
      },
      ...(deps.reportError ? { reportError: deps.reportError } : {}),
    });
  }

  /** Loads preferences, then starts following navigation. */
  async start(): Promise<void> {
    await this.deps.store.load();
    this.deps.store.watch();
    this.unsubscribeStore = this.deps.store.subscribe((settings) => {
      this.onSettings(settings);
    });
    this.patch({ settings: this.deps.store.settings });
    this.lifecycle.start();
  }

  stop(): void {
    this.lifecycle.stop();
    this.unsubscribeStore?.();
    this.unsubscribeStore = null;
    this.detachSession();
    this.patch({ phase: 'inactive', session: null, showOnboarding: false });
    this.listeners.clear();
  }

  getState(): PageState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Fallback for navigations YouTube did not announce. */
  syncWithUrl(url: string): void {
    this.lifecycle.syncWithUrl(url);
  }

  // ---- Toolbar commands (no-ops without an active session) ----------------------------------

  setSort(mode: SortMode): void {
    this.session?.setSort(mode);
  }

  applyFilters(filters: FilterCriteria): void {
    if (!this.session) return;
    this.session.applyFilters(filters);
    this.rememberFilters(filters);
  }

  clearFilters(): void {
    this.applyFilters(NO_FILTERS);
  }

  removeFilter(key: ActiveFilterKey): void {
    const current = this.session?.snapshot().filters;
    if (current) this.applyFilters(removeFilter(current, key));
  }

  setHideShorts(hide: boolean): void {
    const current = this.session?.snapshot().filters;
    if (current) this.applyFilters({ ...current, hideShorts: hide });
  }

  originalOrder(): void {
    this.session?.originalOrder();
  }

  resetAll(): void {
    if (!this.session) return;
    this.session.resetAll();
    this.rememberFilters(NO_FILTERS);
  }

  reapply(): void {
    this.session?.reapply();
  }

  pause(): void {
    this.session?.pause();
  }

  resume(): void {
    this.session?.resume();
  }

  /** Starts a fresh session for the current page (after an error or a missing results list). */
  retry(): void {
    this.lifecycle.restart(this.deps.win.location.href);
  }

  dismissOnboarding(): void {
    this.patch({ showOnboarding: false });
    void this.deps.store.update({ onboardingDismissed: true });
  }

  // ---- Internals ------------------------------------------------------------------------------

  private onLifecycle(lifecycleState: LifecycleState): void {
    this.detachSession();
    if (lifecycleState.kind === 'active') {
      this.session = lifecycleState.session;
      const session = lifecycleState.session;
      this.unsubscribeSession = session.subscribe((snapshot) => {
        if (snapshot.status === 'disposed' && this.session === session) {
          // The session ended on its own (YouTube replaced the results list): start a new one.
          queueMicrotask(() => {
            if (this.session === session) this.lifecycle.restart(this.deps.win.location.href);
          });
          return;
        }
        this.patch({
          session: snapshot,
          showOnboarding: !this.state.settings.onboardingDismissed && snapshot.eligibleCount > 0,
        });
      });
    }
    this.patch({
      phase: lifecycleState.kind,
      session: this.session ? this.session.snapshot() : null,
      localeSupported: this.deps.localeSupported(),
    });
  }

  private onSettings(settings: Settings): void {
    const previous = this.state.settings;
    this.patch({
      settings,
      showOnboarding: this.state.showOnboarding && !settings.onboardingDismissed,
    });
    if (settings.enabled !== previous.enabled) {
      if (settings.enabled) this.lifecycle.restart(this.deps.win.location.href);
      else this.lifecycle.leave();
    }
    if (settings.autoReapply !== previous.autoReapply) {
      this.session?.setAutoReapply(settings.autoReapply);
    }
  }

  private rememberFilters(filters: FilterCriteria): void {
    if (!this.state.settings.rememberFilters) return;
    void this.deps.store.update({
      lastFilters: countActiveFilters(filters) === 0 ? null : filters,
    });
  }

  private detachSession(): void {
    this.unsubscribeSession?.();
    this.unsubscribeSession = null;
    this.session = null;
  }

  private patch(changes: Partial<PageState>): void {
    this.state = { ...this.state, ...changes };
    for (const listener of this.listeners) listener(this.state);
  }
}
