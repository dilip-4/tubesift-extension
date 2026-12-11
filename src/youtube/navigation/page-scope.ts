/**
 * Decides whether TubeSift may activate on a URL.
 *
 * The content script is injected on every www.youtube.com page because YouTube navigates as a
 * single-page app (a user can go from the homepage to search results without a page load).
 * Activation is gated here to the desktop search results page only.
 */
const SUPPORTED_HOST = 'www.youtube.com';
const SEARCH_RESULTS_PATH = '/results';

export function isSupportedSearchPage(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return (
    parsed.protocol === 'https:' &&
    parsed.hostname === SUPPORTED_HOST &&
    parsed.pathname === SEARCH_RESULTS_PATH &&
    (parsed.searchParams.get('search_query') ?? '').trim() !== ''
  );
}
