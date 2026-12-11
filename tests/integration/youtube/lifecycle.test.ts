import { afterEach, describe, expect, it, vi } from 'vitest';
import { SearchLifecycle, type LifecycleState } from '@/application/lifecycle';
import { SearchSession } from '@/application/search-session';
import { NO_FILTERS } from '@/core/filtering/filter';
import { englishParser } from '@/core/normalization/locale';
import { watchNavigation } from '@/youtube/navigation';
import { ResultsObserver } from '@/youtube/observer';
import { OccurrenceRegistry } from '@/youtube/registry';
import { ResultsRenderer } from '@/youtube/renderer';
import { yt } from '@/youtube/selectors';
import { waitForElement } from '@/youtube/wait';
import { isSupportedSearchPage } from '@/youtube/navigation/page-scope';
import {
  continuation,
  mount,
  searchPage,
  section,
  video,
  visualVideoIds,
} from '../../fixtures/youtube-dom';

const PAGE = searchPage([
  section([video({ id: 'vid0000000A', meta: ['1K'] }), video({ id: 'vid0000000B', meta: ['9M'] })]),
  continuation(),
]);

function setUrl(path: string): void {
  window.history.replaceState({}, '', path);
}

function createLifecycle(states: LifecycleState[] = []) {
  const renderer = new ResultsRenderer(document);
  const lifecycle = new SearchLifecycle({
    win: window,
    // jsdom runs on http://localhost; map it onto the real host for the URL gate.
    isSupportedUrl: (url) =>
      isSupportedSearchPage(url.replace(/^http:\/\/localhost(:\d+)?/, 'https://www.youtube.com')),
    findResultsList: (signal) =>
      waitForElement(document, yt.resultsList, { timeoutMs: 200, signal }),
    createSession: (list, sessionId) => {
      const session = new SearchSession(
        {
          list,
          registry: new OccurrenceRegistry(sessionId, englishParser, Date.now()),
          renderer,
          createObserver: (onChange) => new ResultsObserver(list, onChange),
          reportError: () => undefined,
        },
        {
          initialSort: 'views-desc',
          initialFilters: NO_FILTERS,
          autoReapply: false,
          startPaused: false,
          canSort: true,
        },
      );
      return session;
    },
    onStateChange: (state) => states.push(state),
  });
  return { lifecycle, states };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  document.body.innerHTML = '';
  setUrl('/');
});

describe('SearchLifecycle', () => {
  it('starts a session on a supported search page and applies the default sort', async () => {
    setUrl('/results?search_query=a');
    const list = mount(PAGE);
    const { lifecycle, states } = createLifecycle();
    lifecycle.start();
    await flush();
    expect(states.map((s) => s.kind)).toEqual(['waiting', 'active']);
    expect(visualVideoIds(list)).toEqual(['vid0000000B', 'vid0000000A']);
    lifecycle.stop();
  });

  it('does nothing on unsupported pages', async () => {
    setUrl('/watch?v=abc');
    mount(PAGE);
    const { lifecycle, states } = createLifecycle();
    lifecycle.start();
    await flush();
    expect(states).toEqual([]);
    expect(lifecycle.currentSession).toBeNull();
    lifecycle.stop();
  });

  it('restores the page synchronously on yt-navigate-start, before YouTube re-stamps', async () => {
    setUrl('/results?search_query=a');
    const list = mount(PAGE);
    const pristine = document.body.innerHTML;
    const { lifecycle } = createLifecycle();
    lifecycle.start();
    await flush();
    expect(document.body.innerHTML).not.toBe(pristine);

    // YouTube's own handler would run after ours; record what it would see.
    let seenByYouTube = '';
    list.addEventListener('yt-navigate-start', () => {
      seenByYouTube = document.body.innerHTML;
    });
    list.dispatchEvent(new CustomEvent('yt-navigate-start', { bubbles: true }));
    expect(seenByYouTube).toBe(pristine);
    expect(lifecycle.currentSession).toBeNull();
    lifecycle.stop();
  });

  it('restores on popstate (Back/Forward emits no yt-navigate-start)', async () => {
    setUrl('/results?search_query=a');
    mount(PAGE);
    const pristine = document.body.innerHTML;
    const { lifecycle } = createLifecycle();
    lifecycle.start();
    await flush();
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(document.body.innerHTML).toBe(pristine);
    lifecycle.stop();
  });

  it('starts a fresh, isolated session after each navigation', async () => {
    setUrl('/results?search_query=a');
    mount(PAGE);
    const { lifecycle, states } = createLifecycle();
    lifecycle.start();
    await flush();
    const first = lifecycle.currentSession;

    document.dispatchEvent(new CustomEvent('yt-navigate-start'));
    setUrl('/results?search_query=b');
    document.dispatchEvent(new CustomEvent('yt-navigate-finish'));
    await flush();

    const second = lifecycle.currentSession;
    expect(second).not.toBeNull();
    expect(second).not.toBe(first);
    expect(first?.snapshot().status).toBe('disposed');
    const ids = states.filter((s) => s.kind === 'active').map((s) => s.sessionId);
    expect(ids).toEqual(['s1', 's2']);
    lifecycle.stop();
  });

  it('leaves search pages for non-search pages', async () => {
    setUrl('/results?search_query=a');
    mount(PAGE);
    const { lifecycle, states } = createLifecycle();
    lifecycle.start();
    await flush();
    document.dispatchEvent(new CustomEvent('yt-navigate-start'));
    setUrl('/watch?v=abc');
    document.dispatchEvent(new CustomEvent('yt-navigate-finish'));
    await flush();
    expect(lifecycle.currentSession).toBeNull();
    expect(states.at(-1)?.kind).toBe('inactive');
    lifecycle.stop();
  });

  it('syncWithUrl is a no-op for the current URL and handles unannounced navigation', async () => {
    setUrl('/results?search_query=a');
    mount(PAGE);
    const { lifecycle, states } = createLifecycle();
    lifecycle.start();
    await flush();
    const session = lifecycle.currentSession;
    lifecycle.syncWithUrl(window.location.href);
    await flush();
    expect(lifecycle.currentSession).toBe(session);

    setUrl('/feed/subscriptions');
    lifecycle.syncWithUrl(window.location.href);
    expect(lifecycle.currentSession).toBeNull();
    expect(states.at(-1)?.kind).toBe('inactive');
    lifecycle.stop();
  });

  it('reports not-found when the results list never appears (bounded wait)', async () => {
    setUrl('/results?search_query=a');
    document.body.innerHTML = '<ytd-app></ytd-app>';
    const { lifecycle, states } = createLifecycle();
    lifecycle.start();
    await new Promise((r) => setTimeout(r, 300));
    expect(states.map((s) => s.kind)).toEqual(['waiting', 'not-found']);
    lifecycle.stop();
  });

  it('cancels a pending start when the user navigates away', async () => {
    setUrl('/results?search_query=a');
    document.body.innerHTML = '<ytd-app></ytd-app>';
    const { lifecycle, states } = createLifecycle();
    lifecycle.start();
    lifecycle.leave();
    mount(PAGE); // list appears after leaving: must not start a session
    await flush();
    expect(lifecycle.currentSession).toBeNull();
    expect(states.map((s) => s.kind)).toEqual(['waiting', 'inactive']);
    lifecycle.stop();
  });

  it('stop removes listeners and restores the page', async () => {
    setUrl('/results?search_query=a');
    mount(PAGE);
    const pristine = document.body.innerHTML;
    const { lifecycle } = createLifecycle();
    lifecycle.start();
    await flush();
    lifecycle.stop();
    expect(document.body.innerHTML).toBe(pristine);
    document.dispatchEvent(new CustomEvent('yt-navigate-finish'));
    await flush();
    expect(lifecycle.currentSession).toBeNull();
  });
});

describe('SearchLifecycle — hardening', () => {
  it('ignores URL fallbacks while YouTube is mid-navigation (stale list is being re-stamped)', async () => {
    setUrl('/results?search_query=a');
    mount(PAGE);
    const { lifecycle, states } = createLifecycle();
    lifecycle.start();
    await flush();
    document.dispatchEvent(new CustomEvent('yt-navigate-start'));
    setUrl('/results?search_query=b');
    lifecycle.syncWithUrl(window.location.href); // e.g. wxt:locationchange firing early
    await flush();
    expect(lifecycle.currentSession).toBeNull();
    document.dispatchEvent(new CustomEvent('yt-navigate-finish'));
    await flush();
    expect(lifecycle.currentSession).not.toBeNull();
    expect(states.filter((s) => s.kind === 'active')).toHaveLength(2);
    lifecycle.stop();
  });

  it('falls back to the URL if YouTube never finishes an announced navigation', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      setUrl('/results?search_query=a');
      mount(PAGE);
      const { lifecycle } = createLifecycle();
      lifecycle.start();
      await flush();
      document.dispatchEvent(new CustomEvent('yt-navigate-start'));
      setUrl('/results?search_query=b');
      vi.setSystemTime(Date.now() + 11_000);
      lifecycle.syncWithUrl(window.location.href);
      await flush();
      expect(lifecycle.currentSession).not.toBeNull();
      lifecycle.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('restart() starts a fresh session immediately, or leaves on unsupported pages', async () => {
    setUrl('/results?search_query=a');
    mount(PAGE);
    const { lifecycle } = createLifecycle();
    lifecycle.start();
    await flush();
    const first = lifecycle.currentSession;
    document.dispatchEvent(new CustomEvent('yt-navigate-start'));
    lifecycle.restart(window.location.href);
    await flush();
    expect(lifecycle.currentSession).not.toBe(first);
    expect(lifecycle.currentSession).not.toBeNull();
    setUrl('/watch?v=x');
    lifecycle.restart(window.location.href);
    expect(lifecycle.currentSession).toBeNull();
    lifecycle.stop();
  });

  it('reports a failed session start as not-found and keeps the page intact', async () => {
    setUrl('/results?search_query=a');
    mount(PAGE);
    const pristine = document.body.innerHTML;
    const states: LifecycleState[] = [];
    const errors: unknown[] = [];
    const lifecycle = new SearchLifecycle({
      win: window,
      isSupportedUrl: () => true,
      findResultsList: (signal) =>
        waitForElement(document, yt.resultsList, { timeoutMs: 200, signal }),
      createSession: () => {
        throw new Error('boom');
      },
      onStateChange: (state) => states.push(state),
      reportError: (_c, e) => errors.push(e),
    });
    lifecycle.start();
    await flush();
    expect(states.map((s) => s.kind)).toEqual(['waiting', 'not-found']);
    expect(errors).toHaveLength(1);
    expect(document.body.innerHTML).toBe(pristine);
    lifecycle.stop();
  });
});

describe('watchNavigation', () => {
  it('stops listening when the signal aborts', () => {
    const controller = new AbortController();
    const leave = vi.fn();
    const enter = vi.fn();
    watchNavigation(window, { leave, enter }, controller.signal);
    document.dispatchEvent(new CustomEvent('yt-navigate-start'));
    document.dispatchEvent(new CustomEvent('yt-navigate-finish'));
    expect(leave).toHaveBeenCalledWith('navigate-start');
    expect(enter).toHaveBeenCalledTimes(1);
    controller.abort();
    document.dispatchEvent(new CustomEvent('yt-navigate-start'));
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(leave).toHaveBeenCalledTimes(1);
  });
});

describe('waitForElement', () => {
  it('resolves immediately when present, later when added, null on timeout or abort', async () => {
    document.body.innerHTML = '<div id="now"></div>';
    await expect(
      waitForElement(document, '#now', { timeoutMs: 50, signal: new AbortController().signal }),
    ).resolves.toBe(document.getElementById('now'));

    const later = waitForElement(document, '#later', {
      timeoutMs: 500,
      signal: new AbortController().signal,
    });
    const el = document.createElement('div');
    el.id = 'later';
    document.body.append(el);
    await expect(later).resolves.toBe(el);

    await expect(
      waitForElement(document, '#never', { timeoutMs: 20, signal: new AbortController().signal }),
    ).resolves.toBeNull();

    const controller = new AbortController();
    const aborted = waitForElement(document, '#never', {
      timeoutMs: 5000,
      signal: controller.signal,
    });
    controller.abort();
    await expect(aborted).resolves.toBeNull();

    const preAborted = new AbortController();
    preAborted.abort();
    await expect(
      waitForElement(document, '#never', { timeoutMs: 5000, signal: preAborted.signal }),
    ).resolves.toBeNull();
  });
});

describe('ResultsObserver', () => {
  it('ignores TubeSift-owned attributes and batches YouTube changes', async () => {
    const list = mount(PAGE);
    const onChange = vi.fn();
    const observer = new ResultsObserver(list, onChange, {
      schedule: (cb) => {
        const t = setTimeout(cb, 0);
        return () => {
          clearTimeout(t);
        };
      },
    });
    observer.start();
    const item = list.querySelector<HTMLElement>('ytd-video-renderer');
    if (!item) throw new Error('fixture has no video');

    item.style.setProperty('order', '5');
    item.setAttribute('data-tubesift-hidden', '');
    await new Promise((r) => setTimeout(r, 10));
    expect(onChange).not.toHaveBeenCalled();

    item.setAttribute('hidden', '');
    list.querySelector('#metadata-line')?.append('x');
    await new Promise((r) => setTimeout(r, 10));
    expect(onChange).toHaveBeenCalledTimes(1);

    item.removeAttribute('hidden');
    observer.discardPending();
    await new Promise((r) => setTimeout(r, 10));
    expect(onChange).toHaveBeenCalledTimes(1);

    observer.disconnect();
    item.setAttribute('hidden', '');
    await new Promise((r) => setTimeout(r, 10));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
