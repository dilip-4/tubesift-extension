/**
 * Sanitised builders for YouTube search-result markup, modelled on the structures observed on
 * 2026-12-11 (docs/FEASIBILITY.md §4). Every title, channel and ID is synthetic; no personal or
 * captured page data is stored. Only the elements and attributes TubeSift reads are reproduced.
 */

export interface VideoOptions {
  id: string;
  title?: string;
  channel?: string;
  /** Metadata-line texts, e.g. ['3.7M', '7y ago'] or ['447 watching']. */
  meta?: string[];
  /** Clock text in the time-status badge, e.g. '12:30'. Omit for no badge text yet. */
  duration?: string;
  durationLabel?: string;
  overlayStyle?: 'DEFAULT' | 'LIVE' | 'UPCOMING' | 'SHORTS';
  live?: boolean;
  shortsLink?: boolean;
  hidden?: boolean;
  /** Reproduces the overlay's duplicated text node seen on live YouTube. */
  duplicateOverlayText?: boolean;
}

const esc = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export function video(o: VideoOptions): string {
  const href = o.shortsLink ? `/shorts/${o.id}` : `/watch?v=${o.id}&amp;pp=synthetic`;
  const title = esc(o.title ?? `Synthetic video ${o.id}`);
  const meta = (o.meta ?? [])
    .map(
      (m) => `<span class="inline-metadata-item style-scope ytd-video-meta-block">${esc(m)}</span>`,
    )
    .join('');
  const label = o.durationLabel ? ` aria-label="${esc(o.durationLabel)}"` : '';
  const badgeText = o.duration ?? '';
  const duplicate = o.duplicateOverlayText
    ? `<div class="ytdThumbnailOverlayTimeStatusRendererTimeStatus" hidden="true"><span>${esc(badgeText)}</span></div>`
    : '';
  const timeStatus = `<ytd-thumbnail-overlay-time-status-renderer overlay-style="${o.overlayStyle ?? 'DEFAULT'}"><div><badge-shape class="ytBadgeShapeHost" role="img"${label}><div class="ytBadgeShapeText" aria-hidden="true">${esc(badgeText)}</div></badge-shape></div>${duplicate}</ytd-thumbnail-overlay-time-status-renderer>`;
  const liveBadge = o.live
    ? '<badge-shape class="ytBadgeShapeHost ytBadgeShapeLive" aria-label="LIVE"><div class="ytBadgeShapeText">LIVE</div></badge-shape>'
    : '';
  return `<ytd-video-renderer class="style-scope ytd-item-section-renderer"${o.hidden ? ' hidden=""' : ''}>
<ytd-thumbnail><a id="thumbnail" href="${href}">${timeStatus}</a></ytd-thumbnail>
<div id="meta"><h3><a id="video-title" href="${href}" title="${title}" aria-label="${title}">${title}</a></h3>
<ytd-video-meta-block><div id="metadata-line">${meta}</div></ytd-video-meta-block>
<div id="channel-info"><ytd-channel-name><yt-formatted-string><a href="/@${esc(o.channel ?? 'synthetic-channel')}">${esc(o.channel ?? 'Synthetic Channel')}</a></yt-formatted-string></ytd-channel-name></div>
${liveBadge}</div>
</ytd-video-renderer>`;
}

export const playlist = (id: string): string =>
  `<yt-lockup-view-model class="ytd-item-section-renderer lockup"><a href="/watch?v=${id}&amp;list=PLsynthetic">Synthetic playlist</a><yt-thumbnail-badge-view-model>12 videos</yt-thumbnail-badge-view-model></yt-lockup-view-model>`;

export const channel = (handle: string): string =>
  `<ytd-channel-renderer class="style-scope ytd-item-section-renderer"><a href="/@${handle}">Synthetic channel card</a></ytd-channel-renderer>`;

export const adSlot = (): string =>
  `<ytd-ad-slot-renderer class="style-scope ytd-item-section-renderer" style=""><ytd-in-feed-ad-layout-renderer><a href="https://ads.example.invalid/">Sponsored</a></ytd-in-feed-ad-layout-renderer></ytd-ad-slot-renderer>`;

export const promotedVideo = (): string =>
  `<ytd-search-pyv-renderer class="style-scope ytd-item-section-renderer"><ytd-video-renderer><a id="video-title" href="/watch?v=promoted000">Sponsored video</a><div id="metadata-line"><span class="inline-metadata-item">9.9M</span></div></ytd-video-renderer></ytd-search-pyv-renderer>`;

export const shortsShelf = (ids: string[]): string =>
  `<grid-shelf-view-model class="ytd-item-section-renderer"><yt-section-header-view-model>Shorts</yt-section-header-view-model>${ids
    .map(
      (id) =>
        `<ytm-shorts-lockup-view-model><a href="/shorts/${id}">Short ${id}</a></ytm-shorts-lockup-view-model>`,
    )
    .join('')}</grid-shelf-view-model>`;

export const mixedShelf = (): string =>
  `<grid-shelf-view-model class="ytd-item-section-renderer"><a href="/shorts/shortmixed1">Short</a><a href="/watch?v=videomixed1">Video</a></grid-shelf-view-model>`;

export const unknownItem = (): string =>
  `<ytd-future-experiment-renderer class="style-scope ytd-item-section-renderer"><a href="/somewhere">Unknown</a></ytd-future-experiment-renderer>`;

export const section = (items: string[], { hidden = false } = {}): string =>
  `<ytd-item-section-renderer class="style-scope ytd-section-list-renderer"${hidden ? ' hidden=""' : ''}><div id="header"></div><div id="spinner-container"></div><div id="contents" class="style-scope ytd-item-section-renderer">${items.join('')}</div><div id="continuations"></div></ytd-item-section-renderer>`;

export const continuation = (): string =>
  `<ytd-continuation-item-renderer class="style-scope ytd-section-list-renderer"><div id="ghost-cards"></div></ytd-continuation-item-renderer>`;

/** A full search page skeleton with the given list children (sections + continuation). */
export function searchPage(listChildren: string[]): string {
  return `<ytd-app><div id="content"><ytd-page-manager><ytd-search>
<ytd-search-header-renderer><button>Filters</button></ytd-search-header-renderer>
<ytd-two-column-search-results-renderer><div id="primary"><ytd-section-list-renderer><div id="contents" class="style-scope ytd-section-list-renderer">${listChildren.join('')}</div></ytd-section-list-renderer></div>
<div id="secondary"><ytd-secondary-search-container-renderer><ytd-section-list-renderer><div id="contents"></div></ytd-section-list-renderer></ytd-secondary-search-container-renderer></div>
</ytd-two-column-search-results-renderer></ytd-search></ytd-page-manager></div></ytd-app>`;
}

/** Mounts markup into the jsdom document and returns the results list. */
export function mount(markup: string): Element {
  document.body.innerHTML = markup;
  const list = document.querySelector(
    'ytd-search ytd-two-column-search-results-renderer #primary ytd-section-list-renderer > #contents',
  );
  if (!list) throw new Error('fixture has no results list');
  return list;
}

/** Appends a new section before the continuation, as YouTube's infinite scroll does. */
export function appendSection(list: Element, items: string[]): void {
  const template = document.createElement('template');
  template.innerHTML = section(items);
  const node = template.content.firstElementChild;
  if (!node) throw new Error('bad section markup');
  const continuationEl = list.querySelector(':scope > ytd-continuation-item-renderer');
  list.insertBefore(node, continuationEl);
}

/**
 * Computes the visual order the stylesheet would produce, independently of the code under test:
 * default order is section position × 10000 + 100 + child position (both 1-based), overridden by
 * an inline `order`. Hidden items (TubeSift or YouTube) are excluded.
 */
export function visualVideoIds(list: Element): string[] {
  const entries: { order: number; dom: number; element: Element }[] = [];
  let dom = 0;
  [...list.children].forEach((sectionEl, sectionIndex) => {
    if (sectionEl.tagName !== 'YTD-ITEM-SECTION-RENDERER' || sectionEl.hasAttribute('hidden'))
      return;
    const contents = [...sectionEl.children].find((c) => c.id === 'contents');
    [...(contents?.children ?? [])].forEach((item, childIndex) => {
      const inline = (item as HTMLElement).style.getPropertyValue('order');
      const order =
        inline === '' ? (sectionIndex + 1) * 10_000 + 100 + childIndex + 1 : Number(inline);
      entries.push({ order, dom: dom++, element: item });
    });
  });
  return entries
    .filter(
      (e) =>
        e.element.tagName === 'YTD-VIDEO-RENDERER' &&
        !e.element.hasAttribute('hidden') &&
        !e.element.hasAttribute('data-tubesift-hidden'),
    )
    .sort((a, b) => a.order - b.order || a.dom - b.dom)
    .map((e) => videoIdOf(e.element));
}

export function videoIdOf(element: Element): string {
  const href = element.querySelector('a#video-title')?.getAttribute('href') ?? '';
  return /(?:v=|\/shorts\/)([\w-]+)/.exec(href)?.[1] ?? '?';
}
