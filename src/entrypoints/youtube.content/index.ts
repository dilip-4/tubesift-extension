import { PageController } from '@/application/page-controller';
import { SearchSession } from '@/application/search-session';
import { getMetadataParser } from '@/core/normalization/locale';
import { SettingsStore } from '@/storage/settings-store';
import { mountToolbar, type DarkModeSource, type MountedToolbar } from '@/ui/toolbar/mount';
import { isSupportedSearchPage } from '@/youtube/navigation/page-scope';
import { ResultsObserver } from '@/youtube/observer';
import { OccurrenceRegistry } from '@/youtube/registry';
import { ResultsRenderer, supportsVisualSort } from '@/youtube/renderer';
import { yt } from '@/youtube/selectors';
import { isYouTubeDark, watchYouTubeTheme } from '@/youtube/theme';
import { waitForElement } from '@/youtube/wait';

/** How long to wait for YouTube to render the results list after a navigation. */
const RESULTS_WAIT_MS = 10_000;
/** Results YouTube stamps within this window after a search are included in the default sort. */
const SETTLE_MS = 2_000;

/** Short, data-free diagnostics: never titles, URLs, queries or other page data. */
function warn(message: string): void {
  console.warn(`[TubeSift] ${message}`);
}

/**
 * TubeSift content script.
 *
 * Matches all of www.youtube.com so that SPA navigation into search results is observed, but
 * only activates on supported search results pages (see page-scope.ts). It runs in Chrome's
 * isolated world: it shares the DOM with YouTube but never reads YouTube's JavaScript objects.
 * Nothing is sent anywhere; all processing happens on the page.
 */
export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_idle',
  // The toolbar's CSS is bundled as a string (?inline) and placed in its own shadow root, so no
  // stylesheet file has to be fetched or exposed through web_accessible_resources.
  cssInjectionMode: 'manual',
  main(ctx) {
    const renderer = new ResultsRenderer(document);
    const store = new SettingsStore(browser.storage.local, warn);
    const parserFor = () => getMetadataParser(document.documentElement.lang);

    const controller = new PageController({
      win: window,
      store,
      isSupportedUrl: isSupportedSearchPage,
      findResultsList: (signal) =>
        waitForElement(document, yt.resultsList, { timeoutMs: RESULTS_WAIT_MS, signal }),
      createSession: (list, sessionId, options) =>
        new SearchSession(
          {
            list,
            registry: new OccurrenceRegistry(sessionId, parserFor(), Date.now()),
            renderer,
            createObserver: (onChange) => new ResultsObserver(list, onChange),
            reportError: (context, error) => {
              warn(`${context} failed: ${error instanceof Error ? error.name : 'unknown error'}`);
            },
          },
          options,
        ),
      canSort: supportsVisualSort(CSS),
      localeSupported: () => parserFor().supported,
      settleMs: SETTLE_MS,
      reportError: (context, error) => {
        warn(`${context} failed: ${error instanceof Error ? error.name : 'unknown error'}`);
      },
    });

    // ---- Theme: "System" follows YouTube's own light/dark theme -------------------------------
    const darkListeners = new Set<() => void>();
    const stopThemeWatch = watchYouTubeTheme(document, () => {
      for (const listener of darkListeners) listener();
    });
    const darkMode: DarkModeSource = {
      subscribe(listener) {
        darkListeners.add(listener);
        return () => darkListeners.delete(listener);
      },
      isDark: () => isYouTubeDark(document),
    };

    // ---- Toolbar mounting: present while a search session is starting or active ---------------
    let toolbar: MountedToolbar | null = null;
    let pendingMount: AbortController | null = null;

    const unmount = (): void => {
      pendingMount?.abort();
      pendingMount = null;
      toolbar?.unmount();
      toolbar = null;
    };

    const ensureMounted = (): void => {
      if (toolbar?.host.isConnected || pendingMount) return;
      toolbar?.unmount();
      toolbar = null;
      const attempt = new AbortController();
      pendingMount = attempt;
      void waitForElement(document, yt.searchHeader, {
        timeoutMs: RESULTS_WAIT_MS,
        signal: attempt.signal,
      }).then((anchor) => {
        if (pendingMount !== attempt) return;
        pendingMount = null;
        if (anchor && controller.getState().phase !== 'inactive') {
          toolbar = mountToolbar(anchor, controller, darkMode, (error) => {
            warn(`toolbar failed: ${error instanceof Error ? error.name : 'unknown error'}`);
          });
        }
      });
    };

    controller.subscribe((state) => {
      if (state.phase === 'inactive') unmount();
      else ensureMounted();
    });

    ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
      controller.syncWithUrl(newUrl.href);
    });
    ctx.onInvalidated(() => {
      unmount();
      controller.stop();
      store.dispose();
      stopThemeWatch();
      renderer.dispose();
    });

    void controller.start();
  },
});
