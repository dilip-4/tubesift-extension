import { isSupportedSearchPage } from '@/youtube/navigation/page-scope';

/**
 * TubeSift content script.
 *
 * Matches all of www.youtube.com so that SPA navigation into search results is observed, but
 * only activates on supported search results pages (see page-scope.ts). It runs in Chrome's
 * isolated world: it shares the DOM with YouTube but never reads YouTube's JavaScript objects.
 *
 * Phase 1 wires the entrypoint and activation gate; the search-session lifecycle, renderer and
 * toolbar are attached in Phases 3–4 (docs/IMPLEMENTATION_PLAN.md).
 */
export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_idle',
  cssInjectionMode: 'ui',
  main(ctx) {
    const evaluate = (): void => {
      document.documentElement.toggleAttribute(
        'data-tubesift-eligible-page',
        isSupportedSearchPage(location.href),
      );
    };
    evaluate();
    ctx.addEventListener(window, 'wxt:locationchange', evaluate);
    ctx.onInvalidated(() => {
      document.documentElement.removeAttribute('data-tubesift-eligible-page');
    });
  },
});
