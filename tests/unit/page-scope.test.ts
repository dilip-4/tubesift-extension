import { describe, expect, it } from 'vitest';
import { isSupportedSearchPage } from '@/youtube/navigation/page-scope';

describe('isSupportedSearchPage', () => {
  it.each([
    'https://www.youtube.com/results?search_query=java+spring+boot',
    'https://www.youtube.com/results?search_query=rust&sp=EgIQAQ%3D%3D',
  ])('accepts desktop search results: %s', (url) => {
    expect(isSupportedSearchPage(url)).toBe(true);
  });

  it.each([
    ['homepage', 'https://www.youtube.com/'],
    ['watch page', 'https://www.youtube.com/watch?v=abc'],
    ['channel page', 'https://www.youtube.com/@channel'],
    ['subscriptions feed', 'https://www.youtube.com/feed/subscriptions'],
    ['results without a query', 'https://www.youtube.com/results'],
    ['results with a blank query', 'https://www.youtube.com/results?search_query=%20'],
    ['mobile site', 'https://m.youtube.com/results?search_query=x'],
    ['YouTube Music', 'https://music.youtube.com/search?q=x'],
    ['YouTube Studio', 'https://studio.youtube.com/'],
    ['embedded player', 'https://www.youtube.com/embed/abc'],
    ['other site', 'https://example.com/results?search_query=x'],
    ['plain http', 'http://www.youtube.com/results?search_query=x'],
    ['not a URL', 'not a url'],
  ])('rejects %s', (_label, url) => {
    expect(isSupportedSearchPage(url)).toBe(false);
  });
});
