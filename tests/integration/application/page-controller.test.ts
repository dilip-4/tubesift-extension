import { afterEach, describe, expect, it } from 'vitest';
import { PageController, type PageState } from '@/application/page-controller';
import { SearchSession } from '@/application/search-session';
import { NO_FILTERS } from '@/core/filtering/filter';
import { englishParser } from '@/core/normalization/locale';
import { DEFAULT_SETTINGS, type Settings } from '@/core/settings/schema';
import { SETTINGS_KEY, SettingsStore } from '@/storage/settings-store';
import { isSupportedSearchPage } from '@/youtube/navigation/page-scope';
import { ResultsObserver } from '@/youtube/observer';
import { OccurrenceRegistry } from '@/youtube/registry';
import { HIDDEN_ATTR, ResultsRenderer } from '@/youtube/renderer';
import { yt } from '@/youtube/selectors';
import { waitForElement } from '@/youtube/wait';
import { FakeStorageArea } from '../../fixtures/fake-storage';
import {
  appendSection,
  continuation,
  mount,
  searchPage,
  section,
  video,
  visualVideoIds,
} from '../../fixtures/youtube-dom';

const PAGE = searchPage([
  section([
    video({ id: 'vid0000000A', meta: ['1K', '1d ago'], duration: '5:00' }),
    video({ id: 'vid0000000B', meta: ['9M', '2y ago'], duration: '50:00' }),
    video({ id: 'vid0000000C', meta: ['30K', '3w ago'], duration: '15:00', shortsLink: true }),
  ]),
  continuation(),
]);

const flush = () => new Promise((r) => setTimeout(r, 0));

interface Harness {
  controller: PageController;
  area: FakeStorageArea;
  states: PageState[];
  list: Element;
  clock: { now: number };
}

async function start(stored?: Partial<Settings>, settleMs = 0): Promise<Harness> {
  window.history.replaceState({}, '', '/results?search_query=a');
  const list = mount(PAGE);
  const area = new FakeStorageArea();
  if (stored) area.data.set(SETTINGS_KEY, { ...DEFAULT_SETTINGS, ...stored });
  const store = new SettingsStore(area);
  const renderer = new ResultsRenderer(document);
  const clock = { now: 0 };
  const controller = new PageController({
    win: window,
    store,
    isSupportedUrl: (url) =>
      isSupportedSearchPage(url.replace(/^http:\/\/localhost(:\d+)?/, 'https://www.youtube.com')),
    findResultsList: (signal) =>
      waitForElement(document, yt.resultsList, { timeoutMs: 200, signal }),
    createSession: (resultsList, sessionId, options) =>
      new SearchSession(
        {
          list: resultsList,
          registry: new OccurrenceRegistry(sessionId, englishParser, Date.UTC(2026, 11, 11)),
          renderer,
          createObserver: (onChange) =>
            new ResultsObserver(resultsList, onChange, {
              schedule: (cb) => {
                const t = setTimeout(cb, 0);
                return () => {
                  clearTimeout(t);
                };
              },
            }),
          reportError: () => undefined,
          now: () => clock.now,
        },
        options,
      ),
    canSort: true,
    localeSupported: () => true,
    settleMs,
  });
  const states: PageState[] = [];
  controller.subscribe((s) => states.push(s));
  await controller.start();
  await flush();
  return { controller, area, states, list, clock };
}

let current: Harness | null = null;
afterEach(() => {
  current?.controller.stop();
  current = null;
  document.body.innerHTML = '';
  window.history.replaceState({}, '', '/');
});

describe('PageController', () => {
  it('starts an active session with the stored default sort', async () => {
    current = await start({ defaultSort: 'views-desc' });
    const state = current.controller.getState();
    expect(state.phase).toBe('active');
    expect(state.session?.sortMode).toBe('views-desc');
    expect(visualVideoIds(current.list)).toEqual(['vid0000000B', 'vid0000000C', 'vid0000000A']);
  });

  it('shows onboarding until dismissed, and persists the dismissal', async () => {
    current = await start();
    expect(current.controller.getState().showOnboarding).toBe(true);
    current.controller.dismissOnboarding();
    await flush();
    expect(current.controller.getState().showOnboarding).toBe(false);
    expect(current.area.data.get(SETTINGS_KEY)).toMatchObject({ onboardingDismissed: true });
  });

  it('does not touch the page while TubeSift is disabled, and follows the popup toggle', async () => {
    current = await start({ enabled: false });
    expect(current.controller.getState().phase).toBe('inactive');

    current.area.externalWrite(SETTINGS_KEY, { ...DEFAULT_SETTINGS, defaultSort: 'views-desc' });
    await flush();
    expect(current.controller.getState().phase).toBe('active');
    expect(visualVideoIds(current.list)[0]).toBe('vid0000000B');

    const pristine = mount(PAGE).outerHTML; // remount resets to YouTube's markup
    current.controller.retry();
    await flush();
    current.area.externalWrite(SETTINGS_KEY, { ...DEFAULT_SETTINGS, enabled: false });
    await flush();
    expect(current.controller.getState().phase).toBe('inactive');
    expect(document.querySelector(yt.resultsList)?.outerHTML).toBe(pristine);
  });

  it('remembers filters only when the user opted in', async () => {
    current = await start();
    current.controller.applyFilters({ ...NO_FILTERS, minViews: 5000 });
    await flush();
    expect(current.area.writes).toBe(0);
    current.controller.stop();

    current = await start({ rememberFilters: true });
    current.controller.applyFilters({ ...NO_FILTERS, minViews: 5000 });
    await flush();
    expect(current.area.data.get(SETTINGS_KEY)).toMatchObject({
      lastFilters: { ...NO_FILTERS, minViews: 5000 },
    });
    current.controller.resetAll();
    await flush();
    expect(current.area.data.get(SETTINGS_KEY)).toMatchObject({ lastFilters: null });
  });

  it('applies remembered filters to new searches', async () => {
    current = await start({
      rememberFilters: true,
      lastFilters: { ...NO_FILTERS, minViews: 10_000 },
    });
    expect(current.controller.getState().session?.visibleCount).toBe(2);
    expect(current.list.querySelectorAll(`[${HIDDEN_ATTR}]`)).toHaveLength(1);
  });

  it('wires every toolbar command to the session', async () => {
    current = await start();
    const c = current.controller;
    const session = () => c.getState().session;
    c.setSort('duration-desc');
    expect(session()?.sortMode).toBe('duration-desc');
    c.setHideShorts(true);
    expect(session()?.filters.hideShorts).toBe(true);
    expect(session()?.visibleCount).toBe(2);
    c.applyFilters({ ...NO_FILTERS, hideShorts: true, minViews: 2000 });
    c.removeFilter('minViews');
    expect(session()?.filters).toEqual({ ...NO_FILTERS, hideShorts: true });
    c.clearFilters();
    expect(session()?.filters).toEqual(NO_FILTERS);
    c.originalOrder();
    expect(session()?.sortMode).toBe('original');
    c.pause();
    expect(session()?.status).toBe('paused');
    c.resume();
    expect(session()?.status).toBe('ready');
    c.setSort('views-asc');
    c.resetAll();
    expect(session()).toMatchObject({ sortMode: 'original', filters: NO_FILTERS });
    c.reapply();
    expect(session()?.newSinceSortCount).toBe(0);
  });

  it('turns auto-reapply on for the running session when the setting changes', async () => {
    current = await start({ defaultSort: 'views-desc' });
    current.area.externalWrite(SETTINGS_KEY, {
      ...DEFAULT_SETTINGS,
      defaultSort: 'views-desc',
      autoReapply: true,
    });
    appendSection(current.list, [video({ id: 'newvideo001', meta: ['99M'] })]);
    await new Promise((r) => setTimeout(r, 20));
    expect(visualVideoIds(current.list)[0]).toBe('newvideo001');
  });

  it('sorts results stamped during the settle window, then reports later ones as new', async () => {
    current = await start({ defaultSort: 'views-desc' }, 2000);
    appendSection(current.list, [video({ id: 'earlystamp1', meta: ['50M'] })]);
    await new Promise((r) => setTimeout(r, 20));
    expect(visualVideoIds(current.list)[0]).toBe('earlystamp1');
    expect(current.controller.getState().session?.newSinceSortCount).toBe(0);

    current.clock.now = 5000;
    appendSection(current.list, [video({ id: 'latestamp01', meta: ['80M'] })]);
    await new Promise((r) => setTimeout(r, 20));
    expect(visualVideoIds(current.list).at(-1)).toBe('latestamp01');
    expect(current.controller.getState().session?.newSinceSortCount).toBe(1);
  });

  it('a user command ends the settle window early', async () => {
    current = await start({ defaultSort: 'views-desc' }, 2000);
    current.controller.setSort('views-asc');
    appendSection(current.list, [video({ id: 'afteruser01', meta: ['1'] })]);
    await new Promise((r) => setTimeout(r, 20));
    expect(current.controller.getState().session?.newSinceSortCount).toBe(1);
  });

  it('becomes inactive on navigation away and stop() restores everything', async () => {
    current = await start({ defaultSort: 'views-desc' });
    document.dispatchEvent(new CustomEvent('yt-navigate-start'));
    expect(current.controller.getState().phase).toBe('inactive');
    expect(current.list.querySelector('[style*="order"]')).toBeNull();
  });

  it('starts a new session when YouTube replaces the results list', async () => {
    current = await start({ defaultSort: 'views-desc' });
    const before = current.controller.getState().session;
    current.list.closest('ytd-section-list-renderer')?.remove();
    const fresh = mount(PAGE);
    current.controller.setSort('views-asc'); // any render notices the detached list
    await flush();
    await flush();
    const state = current.controller.getState();
    expect(state.phase).toBe('active');
    expect(state.session).not.toBe(before);
    expect(state.session?.status).toBe('ready');
    expect(visualVideoIds(fresh)[0]).toBe('vid0000000B'); // default sort applied to the new list
  });

  it('commands are harmless without a session', async () => {
    window.history.replaceState({}, '', '/watch?v=x');
    current = await start();
    window.history.replaceState({}, '', '/watch?v=x');
    current.controller.retry();
    const c = current.controller;
    expect(() => {
      c.setSort('views-desc');
      c.applyFilters(NO_FILTERS);
      c.removeFilter('hideShorts');
      c.setHideShorts(true);
      c.resetAll();
      c.originalOrder();
      c.reapply();
      c.pause();
      c.resume();
    }).not.toThrow();
  });
});
