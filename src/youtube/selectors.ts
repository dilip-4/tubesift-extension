/**
 * Every YouTube-specific selector, tag name and attribute TubeSift relies on.
 * Observed on the desktop search results page on 2026-12-11 (docs/FEASIBILITY.md §4).
 * Nothing outside src/youtube may hard-code YouTube markup.
 */
export const yt = {
  /** The search results list; its children are item sections plus the continuation loader. */
  resultsList:
    'ytd-search ytd-two-column-search-results-renderer #primary ytd-section-list-renderer > #contents',
  /** The native filter header; the toolbar is mounted directly after it. */
  searchHeader: 'ytd-search ytd-search-header-renderer',
  searchRoot: 'ytd-search',

  tags: {
    itemSection: 'YTD-ITEM-SECTION-RENDERER',
    video: 'YTD-VIDEO-RENDERER',
    playlistLockup: 'YT-LOCKUP-VIEW-MODEL',
    channel: 'YTD-CHANNEL-RENDERER',
    gridShelf: 'GRID-SHELF-VIEW-MODEL',
    reelShelf: 'YTD-REEL-SHELF-RENDERER',
    continuation: 'YTD-CONTINUATION-ITEM-RENDERER',
  },
  /** Sponsored content. TubeSift never writes to these elements. */
  sponsoredTags: new Set([
    'YTD-AD-SLOT-RENDERER',
    'YTD-SEARCH-PYV-RENDERER',
    'YTD-PROMOTED-SPARKLES-WEB-RENDERER',
    'YTD-PROMOTED-VIDEO-RENDERER',
    'YTD-IN-FEED-AD-LAYOUT-RENDERER',
  ]),

  /** Id of an item section's child that holds the result items. */
  sectionContentsId: 'contents',

  video: {
    thumbnailLink: 'a#thumbnail',
    titleLink: 'a#video-title',
    metadataItems: '#metadata-line span.inline-metadata-item',
    channelLink: '#channel-info ytd-channel-name a, ytd-channel-name a',
    timeStatus: 'ytd-thumbnail-overlay-time-status-renderer',
    timeStatusText: 'badge-shape .ytBadgeShapeText',
    timeStatusBadge: 'badge-shape',
    liveBadge: 'badge-shape.ytBadgeShapeLive',
    overlayStyleAttr: 'overlay-style',
  },
  shelf: {
    itemLinks: 'a[href]',
  },
} as const;

/** Elements YouTube keeps in the list but hides (stale, pooled renderers). */
export function isPooledHidden(element: Element): boolean {
  return element.hasAttribute('hidden');
}
